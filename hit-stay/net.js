/* HIT, STAY — 실시간 방 (Firebase Realtime Database)
   `tosil-family` 프로젝트의 `tosil_story/hitstay` 아래를 씁니다.
   보안 규칙이 로그인(익명 인증)을 요구하므로, 쓰기 전에 먼저 익명 로그인을 합니다.
   플레이어 id(pid)는 익명 uid를 그대로 써서, 내 패(private/{uid})와 내 자리(presence/{uid})를
   나(그리고 방장)만 읽고 쓸 수 있습니다.
   방장 브라우저가 룰 엔진을 돌리고, 공개 상태(state)만 모두에게,
   각자의 패(private/{pid})는 그 사람에게만 보냅니다. */
(function (global) {
  'use strict';

  var ROOT = 'tosil_story/hitstay/rooms';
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
  var dbCache = null;
  var authReady = null;

  /* 익명 로그인 — 한 번만 하고, uid를 돌려줍니다. 실패하면 null(Firebase는 읽기/쓰기를 거부) */
  function ready() {
    if (authReady) return authReady;
    if (!global.firebase || typeof global.firebase.auth !== 'function') {
      authReady = Promise.resolve(null);
      return authReady;
    }
    var auth;
    try { auth = global.firebase.auth(); } catch (e) {
      authReady = Promise.resolve(null);
      return authReady;
    }
    if (auth.currentUser && auth.currentUser.uid) {
      authReady = Promise.resolve(auth.currentUser.uid);
      return authReady;
    }
    authReady = auth.signInAnonymously().then(function (cred) {
      return (cred && cred.user && cred.user.uid) || (auth.currentUser && auth.currentUser.uid) || null;
    }).catch(function (e) {
      console.warn('[hitstay] 익명 로그인 실패', e);
      return (auth.currentUser && auth.currentUser.uid) || null;
    });
    return authReady;
  }

  function db() {
    if (dbCache) return dbCache;
    if (!global.firebase || typeof global.firebase.database !== 'function') return null;
    try {
      var app = global.firebase.apps && global.firebase.apps.length
        ? global.firebase.app() : global.firebase.initializeApp(FB_CONFIG);
      dbCache = global.firebase.database(app);
    } catch (e) { console.warn('[hitstay] firebase init', e); dbCache = null; }
    return dbCache;
  }

  function code4() {
    var s = '';
    for (var i = 0; i < 4; i++) s += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
    return s;
  }

  function now() { return Date.now(); }

  /* ───────── 방장 ───────── */
  function HostRoom(engine, pid, name) {
    this.engine = engine;
    this.pid = pid;
    this.name = name;
    this.code = engine.code;
    this.ref = null;
    this.lastPrivate = {};
    this.lastState = '';
    this.presenceRef = null;
    this.alive = false;
  }

  HostRoom.prototype.open = function () {
    var self = this;
    return ready().then(function () { return self._open(); });
  };

  HostRoom.prototype._open = function () {
    var self = this;
    var database = db();
    if (!database) return Promise.reject(new Error('firebase-unavailable'));

    function attempt(n) {
      var code = (n === 0 && self.code) ? self.code : code4();
      /* 규칙 때문에 방 전체가 아니라 meta(방 있음 표시)만 확인합니다 */
      return database.ref(ROOT + '/' + code + '/meta').once('value').then(function (snap) {
        if (snap.exists()) {
          if (n >= 8) throw new Error('no-room-code');
          return attempt(n + 1);
        }
        self.code = code;
        self.engine.code = code;
        self.ref = database.ref(ROOT + '/' + code);
        return self._boot();
      });
    }
    return attempt(0);
  };

  HostRoom.prototype._boot = function () {
    var self = this;
    var ref = this.ref;
    this.alive = true;

    /* 1) 오래된 방 정리 대상 표시 + 내 접속 */
    ref.child('meta').set({ createdAt: now(), hostId: this.pid, ver: 1 });
    this.presenceRef = ref.child('presence/' + this.pid);
    this.presenceRef.set({ name: this.name, online: true, ts: now() });
    this.presenceRef.onDisconnect().update({ online: false, ts: now() });
    ref.child('meta/hostOnline').onDisconnect().set(false);

    /* 2) 들어오는 요청 */
    var inRef = ref.child('in');
    inRef.on('child_added', function (snap) {
      var msg = snap.val() || {};
      var key = snap.key;
      inRef.child(key).remove().catch(function () {});
      self._handle(msg);
    });

    /* 3) 접속 상태 */
    ref.child('presence').on('value', function (snap) {
      var val = snap.val() || {};
      Object.keys(val).forEach(function (pid) {
        if (pid === self.pid) return;
        var p = self.engine._p(pid);
        if (!p) return;
        var off = !val[pid] || val[pid].online === false;
        self.engine.setOffline(pid, off);
      });
    });

    /* 4) 엔진 상태 → DB (화면 갱신용 기존 콜백은 그대로 이어서 부릅니다) */
    var prevState = this.engine.onState;
    var prevPriv = this.engine.onPrivate;
    this.engine.onState = function (pub) {
      if (prevState) { try { prevState(pub); } catch (e) {} }
      self.publish(pub);
    };
    this.engine.onPrivate = function (pid2, priv) {
      if (prevPriv) { try { prevPriv(pid2, priv); } catch (e) {} }
      self.publishPrivate(pid2, priv);
    };
    this.publish(this.engine.publicState());
    for (var i = 0; i < this.engine.players.length; i++) {
      var p = this.engine.players[i];
      if (!p.bot) this.publishPrivate(p.id, this.engine.privateState(p));
    }
    this.engine.emit();
    return Promise.resolve(this.code);
  };

  HostRoom.prototype._handle = function (msg) {
    var self = this;
    var type = msg.type;
    var pid = msg.pid;
    if (!type || !pid) return;
    if (type === 'join') {
      var p = this.engine._p(pid);
      if (!p) {
        var added = this.engine.addPlayer(pid, msg.name || '플레이어', false);
        if (!added) {
          this.ref.child('private/' + pid + '/denied').set(true).catch(function () {});
          return;
        }
      } else {
        p.name = String(msg.name || p.name).slice(0, 8);
      }
      this.engine.setOffline(pid, false);
      this.publish(this.engine.publicState());
      this.publishPrivate(pid, this.engine.privateState(this.engine._p(pid)));
      return;
    }
    if (type === 'leave') {
      if (this.engine.phase === 'lobby') this.engine.removePlayer(pid);
      return;
    }
    if (type === 'bot' && pid === this.engine.hostId) {
      if (msg.payload === 'add') this.engine.addBot();
      else this.engine.removeLastBot();
      return;
    }
    if (type === 'mode' && pid === this.engine.hostId) {
      this.engine.setMode(msg.payload);
      return;
    }
    if (type === 'start' && pid === this.engine.hostId) {
      this.engine.startGame();
      return;
    }
    this.engine.act(pid, type, msg.payload);
  };

  HostRoom.prototype.publish = function (pub) {
    if (!this.ref || !this.alive) return;
    var json;
    try { json = JSON.stringify(pub); } catch (e) { return; }
    if (json === this.lastState) return;
    this.lastState = json;
    this.ref.child('state').set(pub).catch(function () {});
  };

  HostRoom.prototype.publishPrivate = function (pid, priv) {
    if (!this.ref || !this.alive) return;
    var p = this.engine._p(pid);
    if (!p || p.bot) return;
    var json;
    try { json = JSON.stringify(priv); } catch (e) { return; }
    if (this.lastPrivate[pid] === json) return;
    this.lastPrivate[pid] = json;
    this.ref.child('private/' + pid).set(priv).catch(function () {});
  };

  HostRoom.prototype.close = function () {
    this.alive = false;
    if (!this.ref) return;
    var ref = this.ref;
    try {
      ref.child('state/hostOnline').set(false);
      this.presenceRef.remove();
      ref.child('in').off();
      ref.child('presence').off();
    } catch (e) {}
  };

  /* ───────── 참가자 ───────── */
  function GuestRoom(code, pid, name, handlers) {
    this.code = String(code || '').toUpperCase().slice(0, 4);
    this.pid = pid;
    this.name = name;
    this.h = handlers || {};
    this.ref = null;
    this.presenceRef = null;
  }

  GuestRoom.prototype.join = function () {
    var self = this;
    return ready().then(function () { return self._join(); });
  };

  GuestRoom.prototype._join = function () {
    var self = this;
    var database = db();
    if (!database) return Promise.reject(new Error('firebase-unavailable'));
    this.ref = database.ref(ROOT + '/' + this.code);

    this.presenceRef = this.ref.child('presence/' + this.pid);
    this.presenceRef.set({ name: this.name, online: true, ts: now() });
    this.presenceRef.onDisconnect().update({ online: false, ts: now() });

    return new Promise(function (resolve, reject) {
      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        reject(new Error('room-not-found'));
      }, 9000);

      self.ref.child('state').on('value', function (snap) {
        var st = snap.val();
        if (!st) return;
        if (!settled) { settled = true; clearTimeout(timer); resolve(self.code); }
        if (self.h.onState) self.h.onState(st);
        var me = (st.players || []).filter(function (p) { return p.id === self.pid; })[0];
        if (!me && st.phase !== 'lobby') return;
      }, function (err) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      });

      self.ref.child('private/' + self.pid).on('value', function (snap) {
        var val = snap.val();
        if (val && val.denied) {
          if (self.h.onDenied) self.h.onDenied();
          reject(new Error('game-started'));
          return;
        }
        if (val && self.h.onPrivate) self.h.onPrivate(val);
      });

      self.ref.child('meta/hostOnline').on('value', function (snap) {
        if (snap.val() === false && self.h.onHostGone) self.h.onHostGone();
      });

      self.send('join');
    });
  };

  GuestRoom.prototype.send = function (type, payload) {
    if (!this.ref) return;
    this.ref.child('in').push({ pid: this.pid, name: this.name, type: type, payload: payload === undefined ? null : payload, ts: now() })
      .catch(function () {});
  };

  GuestRoom.prototype.leave = function () {
    if (!this.ref) return;
    try {
      this.send('leave');
      this.presenceRef.remove();
      this.ref.child('state').off();
      this.ref.child('private/' + this.pid).off();
      this.ref.child('meta/hostOnline').off();
    } catch (e) {}
  };

  global.HitStayNet = {
    available: function () { return !!db(); },
    ready: ready,
    db: db,
    newCode: code4,
    ROOT: ROOT,
    HostRoom: HostRoom,
    GuestRoom: GuestRoom
  };
})(window);
