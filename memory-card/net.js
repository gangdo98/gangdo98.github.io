/* 토실이 메모리 카드 — 가족 최고 기록 (Firebase Realtime Database)
   그냥 틀린그림찾기(spot-diff/net.js)와 같은 가족 DB(tosil-family)를 쓰고,
   `tosil_story/playroom/memorycard/best/{난이도}` 아래에만 쓴다.
   · 보안 규칙이 로그인(익명 인증)을 요구하므로 쓰기 전에 익명 로그인을 한다.
   · 기록은 '뒤집기 횟수 → 시간' 순으로 더 좋은 것만 남긴다(트랜잭션).
   · Firebase 가 없거나 규칙에 막히면 조용히 null 을 돌려주고, 게임은
     localStorage 기록만으로 그대로 돌아간다. */
(function (global) {
  'use strict';

  var BASE = 'tosil_story/playroom/memorycard';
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
    if (m) qaName = 'qa' + m[1];
  } catch (e) { }

  var dbCache = null, authReady = null, uidCache = null;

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
    try { dbCache = global.firebase.database(a); } catch (e) { dbCache = null; }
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
    }).catch(function (e) {
      console.warn('[memorycard] 익명 로그인 실패', e && e.code);
      return null;
    });
    return authReady;
  }

  function better(a, b) {
    /* a 가 b 보다 좋은 기록인가 (없으면 a 가 좋다) */
    if (!a) return false;
    if (!b) return true;
    if (a.moves !== b.moves) return a.moves < b.moves;
    return a.time < b.time;
  }

  /* 가족 최고 기록 읽기 */
  function familyBest(level) {
    var d = db();
    if (!d) return Promise.resolve(null);
    return ready().then(function () {
      if (!uidCache) return null;
      return d.ref(BASE + '/best/' + level).once('value').then(function (s) {
        var v = s.val();
        if (!v || typeof v.moves !== 'number') return null;
        return { moves: v.moves, time: v.time || 0, stars: v.stars || 0, at: v.at || 0 };
      }).catch(function () { return null; });
    }).catch(function () { return null; });
  }

  /* 내 기록 올리기 — 더 좋을 때만 남는다 */
  function submit(level, rec) {
    var d = db();
    if (!d) return Promise.resolve(false);
    return ready().then(function () {
      if (!uidCache) return false;
      var ref = d.ref(BASE + '/best/' + level);
      return ref.transaction(function (cur) {
        var next = { moves: rec.moves, time: rec.time, stars: rec.stars, at: Date.now(), by: uidCache };
        if (better(next, cur)) return next;
        return cur;   /* 그대로 두면 서버에 쓰지 않는다 */
      }).then(function (res) {
        return !!(res && res.committed);
      }).catch(function () { return false; });
    }).catch(function () { return false; });
  }

  global.MCNet = { ready: ready, familyBest: familyBest, submit: submit };
})(window);
