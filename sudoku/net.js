/* 토실이 클래식 스도쿠 — Firebase Realtime Database 연동(2인 대전)
   가족 DB(tosil-family)의 `tosil_story/playroom/sudoku` 아래만 쓴다.
     rooms/{4자리}/meta      { lv, idx, host, status:'waiting'|'play'|'done', round, at, startedAt }
     rooms/{4자리}/players/{uid} { seat, filled, mistakes, done, ms, t }
   보안 규칙이 익명 로그인을 요구하므로 쓰기 전에 먼저 로그인한다.
   실패해도 게임은 화면 안에서 그대로 돌아간다(조용히 null/false). */
(function (global) {
  'use strict';

  var BASE = 'tosil_story/playroom/sudoku';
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

  function createRoom(code, meta) {
    var d = db();
    if (!d) return Promise.reject(new Error('no db'));
    return ready().then(function (u) {
      if (!u) throw new Error('no auth');
      return d.ref(BASE + '/rooms/' + code + '/meta').set({
        lv: meta.lv || 'medium', idx: meta.idx | 0,
        host: u, status: 'waiting', round: 0, at: now(), startedAt: 0
      });
    }).then(function () {
      return d.ref(BASE + '/rooms/' + code + '/players/' + uidCache).set({
        seat: 0, filled: 0, mistakes: 0, done: false, ms: 0, t: now()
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

  function joinRoom(code, seat) {
    var d = db();
    if (!d) return Promise.reject(new Error('no db'));
    return ready().then(function (u) {
      if (!u) throw new Error('no auth');
      return d.ref(BASE + '/rooms/' + code + '/players/' + u).update({
        seat: seat | 0, filled: 0, mistakes: 0, done: false, ms: 0, t: now()
      });
    });
  }

  function playerSet(code, data) {
    var d = db();
    if (!d) return;
    ready().then(function (u) {
      if (!u) return;
      var patch = { filled: data.filled | 0, mistakes: data.mistakes | 0, done: !!data.done, t: now() };
      if (data.ms != null) patch.ms = data.ms | 0;
      if (data.seat != null) patch.seat = data.seat | 0;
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

  function startRoom(code, round) {
    var d = db();
    if (!d) return Promise.resolve(false);
    return d.ref(BASE + '/rooms/' + code + '/meta').update({
      status: 'play', startedAt: now(), round: round | 0
    }).then(function () { return true; }).catch(function () { return false; });
  }

  function leaveRoom(code, u) {
    var d = db();
    if (!d) return;
    try { d.ref(BASE + '/rooms/' + code + '/players/' + (u || uidCache)).remove(); } catch (e) { }
    offRoom();
  }

  global.SUDOKU_NET = {
    ready: ready, uid: uid, now: now,
    createRoom: createRoom, getRoom: getRoom, joinRoom: joinRoom, playerSet: playerSet,
    onRoom: onRoom, offRoom: offRoom, startRoom: startRoom, leaveRoom: leaveRoom
  };
})(window);
