/* 토실이 네모네모 — Firebase Realtime Database 연동
   가족 DB(tosil-family)의 `tosil_story/playroom/nonogram` 아래만 쓴다.
     players/{uid}/save       — 푼 판·데일리·도감·설정(폰과 클라우드 함께 저장)
     rooms/{4자리}/meta       { lv, host, status:'waiting'|'play', round, at, startedAt }
     rooms/{4자리}/players/{uid} { seat, filled, total, done, hearts, ms, t, lv }
   보안 규칙이 익명 로그인을 요구하므로 쓰기 전에 먼저 로그인한다.
   실패해도 게임은 화면 안에서 그대로 돌아간다(조용히 null/false).
*/
(function (global) {
  'use strict';

  var BASE = 'tosil_story/playroom/nonogram';
  var FB_CONFIG = {
    apiKey: 'AIzaSyCvKMCwlJ-C0hgNQU_9mdWckhWciYa49js',
    authDomain: 'tosil-family.firebaseapp.com',
    databaseURL: 'https://tosil-family-default-rtdb.asia-southeast1.firebasedatabase.app',
    projectId: 'tosil-family',
    storageBucket: 'tosil-family.firebasestorage.app',
    messagingSenderId: '1017568368990',
    appId: '1:1017568368990:web:f6a30f86556847b01957cf'
  };

  var qaName = null;
  try {
    var m = /[?&]qa=([a-z0-9]{1,8})/i.exec(location.search || '');
    if (m) qaName = 'qa' + m[1].toLowerCase();
  } catch (e) { }

  var dbCache = null, authReady = null, uidCache = null, offset = 0, roomRefObj = null, roomCb = null;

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
    } catch (e) { dbCache = null; }
    return dbCache;
  }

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
    }).catch(function () { return null; });
    return authReady;
  }

  function uid() { return uidCache; }
  function now() { return Date.now() + offset; }

  /* ── 저장 ── */
  function saveRead() {
    var d = db();
    if (!d) return Promise.resolve(null);
    return ready().then(function (u) {
      if (!u) return null;
      return d.ref(BASE + '/players/' + u + '/save').get().then(function (snap) {
        return snap && snap.exists() ? snap.val() : null;
      });
    }).catch(function () { return null; });
  }

  function saveWrite(obj) {
    var d = db();
    if (!d) return Promise.resolve(false);
    return ready().then(function (u) {
      if (!u) return false;
      var data = {
        done: obj.done || {}, daily: obj.daily || {}, best: obj.best || {},
        seen: obj.seen || {}, t: now()
      };
      return d.ref(BASE + '/players/' + u + '/save').set(data).then(function () { return true; });
    }).catch(function () { return false; });
  }

  /* ── 방 ── */
  function createRoom(code, meta) {
    var d = db();
    if (!d) return Promise.reject(new Error('no db'));
    return ready().then(function (u) {
      if (!u) throw new Error('no auth');
      return d.ref(BASE + '/rooms/' + code + '/meta').set({
        lv: meta.lv, host: u, status: 'waiting', round: 0, at: now(), startedAt: 0,
        size: meta.size | 0
      });
    }).then(function () {
      return d.ref(BASE + '/rooms/' + code + '/players/' + uidCache).set({
        seat: 0, filled: 0, total: meta.total | 0, done: false, hearts: 3, ms: 0, t: now(), lv: meta.lv
      });
    });
  }

  function getRoom(code) {
    var d = db();
    if (!d) return Promise.resolve(null);
    return d.ref(BASE + '/rooms/' + code).get().then(function (snap) {
      return snap && snap.exists() ? snap.val() : null;
    }).catch(function () { return null; });
  }

  function joinRoom(code, meta) {
    var d = db();
    if (!d) return Promise.reject(new Error('no db'));
    return ready().then(function (u) {
      if (!u) throw new Error('no auth');
      return d.ref(BASE + '/rooms/' + code).get().then(function (snap) {
        if (!snap || !snap.exists()) throw new Error('no room');
        var val = snap.val();
        var players = val.players || {};
        var seats = Object.keys(players).map(function (k) { return players[k].seat | 0; });
        var seat = seats.indexOf(0) === -1 ? (seats.length ? 1 : 0) : (seats.indexOf(1) === -1 ? 1 : 0);
        if (Object.keys(players).length >= 2) seat = 1;
        return d.ref(BASE + '/rooms/' + code + '/players/' + uidCache).set({
          seat: seat, filled: 0, total: meta.total | 0, done: false, hearts: 3, ms: 0, t: now(), lv: meta.lv
        }).then(function () { return val; });
      });
    });
  }

  function playerSet(code, data) {
    var d = db();
    if (!d) return;
    ready().then(function (u) {
      if (!u) return;
      var patch = {};
      if (data.filled != null) patch.filled = data.filled | 0;
      if (data.total != null) patch.total = data.total | 0;
      if (data.hearts != null) patch.hearts = data.hearts | 0;
      if (data.done != null) patch.done = !!data.done;
      if (data.ms != null) patch.ms = data.ms | 0;
      if (data.seat != null) patch.seat = data.seat | 0;
      if (data.lv != null) patch.lv = data.lv;
      patch.t = now();
      return d.ref(BASE + '/rooms/' + code + '/players/' + u).update(patch);
    }).catch(function () { });
  }

  function onRoom(code, cb) {
    var d = db();
    if (!d) return;
    offRoom();
    roomCb = cb;
    roomRefObj = d.ref(BASE + '/rooms/' + code);
    roomRefObj.on('value', function (snap) { if (roomCb) roomCb(snap.val(), code); });
  }

  function offRoom() {
    if (roomRefObj) { try { roomRefObj.off(); } catch (e) { } }
    roomRefObj = null;
    roomCb = null;
  }

  function startRoom(code, lv) {
    var d = db();
    if (!d) return Promise.resolve(false);
    return d.ref(BASE + '/rooms/' + code + '/meta').update({
      status: 'play', lv: lv, startedAt: now(), round: (new Date().getTime() % 100000) | 0
    }).then(function () { return true; }).catch(function () { return false; });
  }

  function leaveRoom(code, u) {
    var d = db();
    if (!d) return;
    try { d.ref(BASE + '/rooms/' + code + '/players/' + (u || uidCache)).remove(); } catch (e) { }
    offRoom();
  }

  global.TOSIL_NONOGRAM_NET = {
    ready: ready, uid: uid, now: now,
    saveRead: saveRead, saveWrite: saveWrite,
    createRoom: createRoom, getRoom: getRoom, joinRoom: joinRoom,
    playerSet: playerSet, onRoom: onRoom, offRoom: offRoom,
    startRoom: startRoom, leaveRoom: leaveRoom
  };
})(window);
