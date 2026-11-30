/* 그냥 틀린그림찾기 · 오락실 — 실시간 2인 대결 방 + 최고 기록 (Firebase Realtime Database)
   새 가족 DB(tosil-family)의 `tosil_story/playroom/spotdiff` 아래를 씁니다.
   · 보안 규칙이 로그인(익명 인증)을 요구하므로, 쓰기 전에 먼저 익명 로그인을 하고
     플레이어 id(pid)는 익명 uid를 그대로 씁니다.
   · rooms/{4자리코드}/state — 방장이 쓰는 공개 상태(단계·출제 순서·시작 시각·결과)
   · rooms/{4자리코드}/live/{uid} — 각자 자기 진행(판·생명·통과 수·끝났는지)을 바로 씁니다
   · rooms/{4자리코드}/in — 참가·시작·재대결 요청 (방장이 읽고 지움)
   · arcade/best — 1인용 최고 도달 판 수 */
(function (global) {
  'use strict';

  var BASE = 'tosil_story/playroom/spotdiff';
  var ROOT = BASE + '/rooms';
  var BEST = BASE + '/arcade/best';
  var CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var FB_CONFIG = {
    apiKey: 'AIzaSyCvKMCwlJ-C0hgNQU_9mdWckhWciYa49js',
    authDomain: 'tosil-family.firebaseapp.com',
    databaseURL: 'https://tosil-family-default-rtdb.asia-southeast1.firebasedatabase.app',
    projectId: 'tosil-family',
    storageBucket: 'tosil-family.firebasestorage.app',
    messagingSenderId: '1017568368990',
    appId: '1:1017568368990:web:f6a30f86556847b01957cf'
  };

  /* QA용: ?qa=이름 으로 열면 그 탭만 별도 익명 계정을 씁니다(한 브라우저에서 두 사람 시험용).
     평소 주소에는 영향이 없습니다. */
  var qaName = null;
  try {
    var m = /[?&]qa=([a-z0-9]{1,8})/i.exec(location.search || '');
    if (m) qaName = 'qa' + m[1];
  } catch (e) { }

  var dbCache = null, offset = 0, authReady = null, uidCache = null;

  function appName() { return qaName || '[DEFAULT]'; }

  function app() {
    if (!global.firebase) return null;
    try {
      if (qaName) {
        return global.firebase.apps.filter(function (a) { return a.name === qaName; })[0] ||
          global.firebase.initializeApp(FB_CONFIG, qaName);
      }
      return global.firebase.apps.length ? global.firebase.app() : global.firebase.initializeApp(FB_CONFIG);
    } catch (e) { return null; }
  }

  function db() {
    if (dbCache) return dbCache;
    var a = app();
    if (!a || typeof global.firebase.database !== 'function') return null;
    try {
      dbCache = global.firebase.database(a);
      dbCache.ref('.info/serverTimeOffset').on('value', function (s) { offset = s.val() || 0; });
    } catch (e) {
      dbCache = null;
    }
    return dbCache;
  }

  /* 익명 로그인 — 한 번만. 실패하면 null(규칙이 읽기/쓰기를 거부한다) */
  function ready() {
    if (authReady) return authReady;
    var a = app();
    if (!a || !global.firebase.auth) { authReady = Promise.resolve(null); return authReady; }
    var auth;
    try { auth = global.firebase.auth(a); } catch (e) { authReady = Promise.resolve(null); return authReady; }
    if (auth.currentUser && auth.currentUser.uid) {
      uidCache = auth.currentUser.uid;
      authReady = Promise.resolve(uidCache);
      return authReady;
    }
    authReady = auth.signInAnonymously().then(function (cred) {
      uidCache = (cred && cred.user && cred.user.uid) || (auth.currentUser && auth.currentUser.uid) || null;
      return uidCache;
    }).catch(function (e) {
      console.warn('[spotdiff] 익명 로그인 실패', e);
      uidCache = (auth.currentUser && auth.currentUser.uid) || null;
      return uidCache;
    });
    return authReady;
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
    this.pid = opts.pid || '';
    this.name = opts.name || '방장';
    this.onState = opts.onState || function () { };
    this.onLive = opts.onLive || function () { };
    this.onError = opts.onError || function () { };
    this.ref = null;
    this.code = '';
    this.live = {};
    this.ended = false;
    this.room = {
      code: '', hostId: this.pid, v: 2, phase: 'lobby',
      plan: [], startAt: 0, createdAt: 0, players: {}, result: null
    };
  }

  HostRoom.prototype.open = function () {
    var self = this;
    return ready().then(function (uid) {
      if (!uid) throw new Error('auth-unavailable');
      self.pid = uid;
      self.room.hostId = uid;
      return self._open();
    });
  };

  HostRoom.prototype._open = function () {
    var self = this;
    var database = db();
    if (!database) return Promise.reject(new Error('firebase-unavailable'));
    function attempt(n) {
      var code = code4();
      /* 규칙이 방 전체 읽기를 막아도 되는 곳이라 존재 확인은 meta 만 봅니다 */
      return database.ref(ROOT + '/' + code + '/meta').once('value').then(function (snap) {
        if (snap.exists()) {
          if (n >= 10) throw new Error('no-room-code');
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
    this.room.code = this.code;
    this.room.createdAt = now();
    this.room.players[this.pid] = { id: this.pid, name: this.name, isHost: true, online: true };

    this.ref.child('meta').set({ code: this.code, createdAt: now(), hostId: this.pid, ver: 2, hostOnline: true })
      .catch(function () { });
    var pres = this.ref.child('presence/' + this.pid);
    pres.set({ name: this.name, online: true, ts: now() });
    pres.onDisconnect().update({ online: false, ts: now() });
    this.ref.child('meta/hostOnline').onDisconnect().set(false);

    var inRef = this.ref.child('in');
    inRef.on('child_added', function (snap) {
      var msg = snap.val() || {};
      inRef.child(snap.key).remove().catch(function () { });
      self._handle(msg);
    });

    this.ref.child('presence').on('value', function (snap) {
      var val = snap.val() || {};
      Object.keys(self.room.players).forEach(function (pid) {
        var p = self.room.players[pid];
        if (!p) return;
        p.online = pid === self.pid ? true : !!(val[pid] && val[pid].online !== false);
      });
    });

    this.ref.child('live').on('value', function (snap) {
      self.live = snap.val() || {};
      self.onLive(self.live);
      self._checkEnd();
    });

    this.publish();
    return Promise.resolve(this.code);
  };

  HostRoom.prototype.addPlayer = function (pid, name) {
    if (this.room.players[pid]) {
      this.room.players[pid].name = String(name || this.room.players[pid].name).slice(0, 10);
      this.room.players[pid].online = true;
      return true;
    }
    if (Object.keys(this.room.players).length >= 2) return false;
    this.room.players[pid] = { id: pid, name: String(name || '도전자').slice(0, 10), isHost: false, online: true };
    return true;
  };

  HostRoom.prototype._handle = function (msg) {
    if (!msg || !msg.type || !msg.pid) return;
    var pid = msg.pid;

    if (msg.type === 'join') {
      if (this.room.phase !== 'lobby' && !this.room.players[pid]) {
        this.ref.child('private/' + pid + '/denied').set(true).catch(function () { });
        return;
      }
      if (!this.addPlayer(pid, msg.name)) {
        this.ref.child('private/' + pid + '/denied').set(true).catch(function () { });
        return;
      }
      this.publish();
      return;
    }

    if (msg.type === 'leave') {
      if (!this.room.players[pid] || pid === this.pid) return;
      this.room.players[pid].online = false;
      this.room.players[pid].left = true;
      if (this.room.phase === 'playing') {
        var l = this.live[pid] || { stage: 1, lives: 0, cleared: 0 };
        this.ref.child('live/' + pid).set({
          stage: Math.max(1, l.stage || 1), lives: 0, cleared: l.cleared || 0,
          done: true, ms: l.ms || 0, left: true
        }).catch(function () { });
      } else {
        delete this.room.players[pid];
      }
      this.publish();
      return;
    }

    if (msg.type === 'rematch') {
      if (pid === this.pid || this.room.players[pid]) this.rematch();
      return;
    }

    if (pid !== this.pid) return;
    if (msg.type === 'start') this.start(msg.payload || {});
  };

  HostRoom.prototype.start = function (payload) {
    if (this.room.phase !== 'lobby') return;
    if (Object.keys(this.room.players).length < 2) return;
    var plan = payload.plan || [];
    if (!plan.length) return;
    this.ended = false;
    this.room.plan = plan.slice(0, 60);
    this.room.phase = 'playing';
    this.room.result = null;
    this.room.startAt = now() + 3600;
    this.ref.child('live').remove().catch(function () { });
    this.live = {};
    this.publish();
  };

  HostRoom.prototype.rematch = function () {
    this.ended = false;
    this.room.phase = 'lobby';
    this.room.plan = [];
    this.room.startAt = 0;
    this.room.result = null;
    this.live = {};
    this.ref.child('live').remove().catch(function () { });
    this.publish();
  };

  HostRoom.prototype._checkEnd = function () {
    if (this.room.phase !== 'playing' || this.ended) return;
    var ids = Object.keys(this.room.players);
    if (ids.length < 2) return;
    var live = this.live || {};
    var doneIds = ids.filter(function (id) { return live[id] && live[id].done; });
    if (!doneIds.length) return;

    if (doneIds.length >= ids.length) { this._finish(); return; }

    /* 한 명이 탈락: 남은 사람이 그 사람보다 앞선 판이면 바로 끝난다 */
    var dead = doneIds[0];
    var alive = ids.filter(function (id) { return doneIds.indexOf(id) < 0; });
    if (alive.length !== 1) return;
    var a = live[alive[0]] || {}, d = live[dead] || {};
    if ((a.stage || 1) > (d.stage || 1)) this._finish();
  };

  HostRoom.prototype._finish = function () {
    var ids = Object.keys(this.room.players);
    var live = this.live || {};
    var rows = {};
    ids.forEach(function (id) {
      var l = live[id] || {};
      rows[id] = {
        name: (this.room.players[id] || {}).name || '플레이어',
        stage: Math.max(1, l.stage || 1),
        lives: Math.max(0, l.lives || 0),
        cleared: Math.max(0, l.cleared || 0),
        ms: Math.max(0, l.ms || 0),
        done: !!l.done,
        left: !!l.left
      };
    }, this);

    var winner = null;
    if (ids.length === 2) {
      var a = rows[ids[0]], b = rows[ids[1]];
      if (a.stage !== b.stage) winner = a.stage > b.stage ? ids[0] : ids[1];
      else if (a.lives !== b.lives) winner = a.lives > b.lives ? ids[0] : ids[1];
    }
    this.ended = true;
    this.room.phase = 'over';
    this.room.result = { winner: winner, rows: rows, at: now() };
    this.publish();
  };

  HostRoom.prototype.publish = function () {
    if (!this.ref) return;
    var pub = clone(this.room);
    this.onState(clone(pub));
    this.ref.child('state').set(pub).catch(function () { });
  };

  HostRoom.prototype.setLive = function (data) {
    if (!this.ref) return;
    this.ref.child('live/' + this.pid).set(data).catch(function () { });
  };

  HostRoom.prototype.close = function () {
    if (!this.ref) return;
    try {
      this.ref.child('meta/hostOnline').set(false);
      this.ref.child('presence/' + this.pid).remove();
      this.ref.child('in').off();
      this.ref.child('presence').off();
      this.ref.child('live').off();
      this.ref.child('state').set({
        code: this.code, hostId: this.pid, v: 2, phase: 'closed',
        plan: [], startAt: 0, createdAt: this.room.createdAt, players: {}, result: null
      }).catch(function () { });
    } catch (e) { }
  };

  /* ───────── 참가자 ───────── */
  function GuestRoom(opts) {
    this.code = String(opts.code || '').toUpperCase().slice(0, 4);
    this.pid = opts.pid || '';
    this.name = opts.name || '도전자';
    this.onState = opts.onState || function () { };
    this.onLive = opts.onLive || function () { };
    this.onDenied = opts.onDenied || function () { };
    this.onHostGone = opts.onHostGone || function () { };
    this.onError = opts.onError || function () { };
    this.ref = null;
  }

  GuestRoom.prototype.join = function () {
    var self = this;
    return ready().then(function (uid) {
      if (!uid) throw new Error('auth-unavailable');
      self.pid = uid;
      return self._join();
    });
  };

  GuestRoom.prototype._join = function () {
    var self = this;
    var database = db();
    if (!database) return Promise.reject(new Error('firebase-unavailable'));
    this.ref = database.ref(ROOT + '/' + this.code);

    return new Promise(function (resolve, reject) {
      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        reject(new Error('room-not-found'));
      }, 12000);

      self.ref.child('state').once('value').then(function (snap) {
        var st = snap.val();
        if (!st || st.phase === 'closed') {
          if (!settled) { settled = true; clearTimeout(timer); reject(new Error('room-not-found')); }
          return;
        }
        var pres = self.ref.child('presence/' + self.pid);
        pres.set({ name: self.name, online: true, ts: now() });
        pres.onDisconnect().update({ online: false, ts: now() });

        self.ref.child('state').on('value', function (s2) {
          var v = s2.val();
          if (!v) return;
          if (!settled) { settled = true; clearTimeout(timer); resolve(self.code); }
          self.onState(v);
        });
        self.ref.child('live').on('value', function (s3) {
          self.onLive(s3.val() || {});
        });
        self.ref.child('private/' + self.pid).on('value', function (s4) {
          var v = s4.val();
          if (v && v.denied) {
            if (self.onDenied) self.onDenied();
            if (!settled) { settled = true; clearTimeout(timer); reject(new Error('room-full')); }
          }
        });
        self.ref.child('meta/hostOnline').on('value', function (s5) {
          if (s5.val() === false) self.onHostGone();
        });
        self.send('join');
      }).catch(function (err) {
        if (!settled) { settled = true; clearTimeout(timer); reject(err); }
      });

      /* 방장이 아직 안 떠 있으면 잠시 뒤 한 번 더 */
      setTimeout(function () {
        if (settled) return;
        self.ref.child('state').once('value').then(function (s) {
          if (s.exists()) self.send('join');
        }).catch(function () { });
      }, 3000);
    });
  };

  GuestRoom.prototype.send = function (type, payload) {
    if (!this.ref) return;
    this.ref.child('in').push({
      pid: this.pid, name: this.name, type: type,
      payload: payload === undefined ? null : payload, ts: now()
    }).catch(function () { });
  };

  GuestRoom.prototype.setLive = function (data) {
    if (!this.ref) return;
    this.ref.child('live/' + this.pid).set(data).catch(function () { });
  };

  GuestRoom.prototype.leave = function () {
    if (!this.ref) return;
    try {
      this.send('leave');
      this.ref.child('presence/' + this.pid).remove();
      this.ref.child('live/' + this.pid).remove();
      this.ref.child('state').off();
      this.ref.child('live').off();
      this.ref.child('private/' + this.pid).off();
      this.ref.child('meta/hostOnline').off();
    } catch (e) { }
  };

  /* ───────── 최고 기록 ───────── */
  function pullBest() {
    return ready().then(function (uid) {
      var d = db();
      if (!d || !uid) return null;
      return d.ref(BEST).once('value').then(function (s) { return s.val() || null; }).catch(function () { return null; });
    });
  }

  function pushBest(stage) {
    return ready().then(function (uid) {
      var d = db();
      if (!d || !uid) return false;
      return d.ref(BEST).transaction(function (cur) {
        if (!cur || (cur.stage || 0) < stage) return { stage: stage, at: Date.now() };
        return cur;
      }).then(function () { return true; }).catch(function () { return false; });
    });
  }

  global.SDRoom = {
    available: function () { return !!db(); },
    ready: ready,
    uid: function () { return uidCache; },
    db: db,
    serverNow: function () { db(); return now(); },
    clockOffset: function () { return offset; },
    newCode: code4,
    pullBest: pullBest,
    pushBest: pushBest,
    HostRoom: HostRoom,
    GuestRoom: GuestRoom,
    ROOT: ROOT,
    BEST: BEST,
    appName: appName
  };
})(window);
