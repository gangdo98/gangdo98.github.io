/* 토실이 메모리 카드 — Firebase Realtime Database 연동
   그냥 틀린그림찾기(spot-diff/net.js)·HIT, STAY와 같은 가족 DB(tosil-family)를 쓰고,
   `tosil_story/playroom/memorycard` 아래만 건드린다.

   · best/{난이도}      — 1인용 가족 최고 기록 (뒤집기 → 시간 순)
   · rooms/{4자리코드}  — 온라인 2인 대결 방
       meta     { level, seed, host, status:'waiting'|'play', at, startedAt }
       players/{uid} { seat:0|1, at }
       state    { turn, open1, open2, matched/{카드번호}, s0, s1, moves, ended, winner }

   보안 규칙이 로그인(익명 인증)을 요구하므로 쓰기 전에 먼저 로그인하고,
   플레이어 id 는 익명 uid 를 그대로 쓴다. 실패하면 조용히 null/false 를 돌려주고
   게임은 화면 안에서만(1인·한 폰 2인) 그대로 돌아간다. */
(function (global) {
  'use strict';

  var BASE = 'tosil_story/playroom/memorycard';
  var ROOMS = BASE + '/rooms/';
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

  /* QA용: ?qa=이름 으로 열면 그 탭만 별도 익명 계정을 씁니다(한 브라우저에서 두 사람 시험용). */
  var qaName = null;
  try {
    var m = /[?&]qa=([a-z0-9]{1,8})/i.exec(location.search || '');
    if (m) qaName = 'qa' + m[1].toLowerCase();
  } catch (e) { }

  var dbCache = null, authReady = null, uidCache = null, offset = 0;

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
    }).catch(function (e) {
      console.warn('[memorycard] 익명 로그인 실패', e && e.code);
      return null;
    });
    return authReady;
  }

  function uid() { return uidCache; }
  function now() { return Date.now() + offset; }

  /* ───────── 1인용 기록 ───────── */
  function better(a, b) {
    if (!a) return false;
    if (!b) return true;
    if (a.moves !== b.moves) return a.moves < b.moves;
    return a.time < b.time;
  }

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

  function submit(level, rec) {
    var d = db();
    if (!d) return Promise.resolve(false);
    return ready().then(function () {
      if (!uidCache) return false;
      return d.ref(BASE + '/best/' + level).transaction(function (cur) {
        var next = { moves: rec.moves, time: rec.time, stars: rec.stars, at: Date.now(), by: uidCache };
        if (better(next, cur)) return next;
        return cur;
      }).then(function (res) { return !!(res && res.committed); })
        .catch(function () { return false; });
    }).catch(function () { return false; });
  }

  /* ───────── 온라인 방 ───────── */
  function code4() {
    var s = '';
    for (var i = 0; i < 4; i += 1) s += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
    return s;
  }
  function newSeed() { return Math.floor(Math.random() * 2147483646) + 1; }

  function safeCode(code) {
    var c = String(code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (c.length !== 4) return null;
    for (var i = 0; i < 4; i += 1) if (CODE_CHARS.indexOf(c.charAt(i)) === -1) return null;
    return c;
  }

  /* 방 만들기 — 4자리 코드가 겹치지 않을 때까지 몇 번 시도 */
  function createRoom(level) {
    return ready().then(function (me) {
      if (!me) throw new Error('로그인이 필요해요');
      var d = db();
      var attempt = function (left) {
        if (left <= 0) throw new Error('방 코드를 만들지 못했어요');
        var code = code4();
        var seed = newSeed();
        return d.ref(ROOMS + code + '/meta').transaction(function (cur) {
          if (cur) return;    /* 이미 있으면 취소하고 다시 */
          return { level: level, seed: seed, host: me, status: 'waiting', at: now() };
        }).then(function (res) {
          if (!(res && res.committed)) return attempt(left - 1);
          return d.ref(ROOMS + code + '/players/' + me).set({ seat: 0, at: now() })
            .then(function () { return { code: code, seed: seed, seat: 0 }; });
        });
      };
      return attempt(6);
    });
  }

  /* 방 참가 — 코드가 없으면 실패, 자리가 없으면 실패 */
  function joinRoom(code) {
    var c = safeCode(code);
    if (!c) return Promise.resolve({ ok: false, reason: '방 코드 4자리를 확인해 주세요' });
    return ready().then(function (me) {
      if (!me) return { ok: false, reason: '연결이 잠시 안 되네요' };
      var d = db();
      var roomRef = d.ref(ROOMS + c);
      return roomRef.once('value').then(function (s) {
        var room = s.val();
        if (!room || !room.meta) return { ok: false, reason: '그런 방 코드가 없어요' };
        if (room.players && room.players[me]) {
          return { ok: true, code: c, seat: room.players[me].seat || 0, meta: room.meta };
        }
        var taken = [];
        if (room.players) Object.keys(room.players).forEach(function (k) { taken.push(room.players[k].seat); });
        var seat = taken.indexOf(0) === -1 ? 0 : (taken.indexOf(1) === -1 ? 1 : null);
        if (seat === null) return { ok: false, reason: '방이 이미 가득 찼어요' };
        return d.ref(ROOMS + c + '/players/' + me).set({ seat: seat, at: now() })
          .then(function () { return { ok: true, code: c, seat: seat, meta: room.meta }; });
      }).catch(function () {
        return { ok: false, reason: '방을 여는 데 실패했어요' };
      });
    }).catch(function () {
      return { ok: false, reason: '연결이 잠시 안 되네요' };
    });
  }

  /* 방 상태 실시간 구독 — 반환값을 부르면 구독 해제 */
  function watchRoom(code, cb) {
    var d = db();
    if (!d || !code) return function () {};
    var ref = d.ref(ROOMS + code);
    var handler = ref.on('value', function (s) {
      cb(s.val() || null);
    }, function () { cb(null); });
    return function () { try { ref.off('value', handler); } catch (e) {} };
  }

  /* 방 안의 여러 경로를 한 번에 쓰기 (예: {'state/open1': null, 'state/turn': 1}) */
  function patch(code, obj) {
    var d = db();
    if (!d || !code) return Promise.resolve(false);
    return d.ref(ROOMS + code).update(obj).then(function () { return true; })
      .catch(function () { return false; });
  }

  function remove(code, path) {
    var d = db();
    if (!d || !code) return Promise.resolve(false);
    return d.ref(ROOMS + code + '/' + path).remove().then(function () { return true; })
      .catch(function () { return false; });
  }

  /* 내 자리 지우기 + 연결이 끊기면 자동으로 지우기 */
  function leave(code) {
    var d = db();
    if (!d || !code || !uidCache) return Promise.resolve(false);
    var ref = d.ref(ROOMS + code + '/players/' + uidCache);
    try { ref.onDisconnect().remove(); } catch (e) {}
    return ref.remove().then(function () { return true; }).catch(function () { return false; });
  }

  /* 접속이 끊겼을 때 내 자리가 남지 않게 */
  function armPresence(code) {
    var d = db();
    if (!d || !code || !uidCache) return;
    try {
      d.ref(ROOMS + code + '/players/' + uidCache).onDisconnect().remove();
      d.ref('.info/connected').on('value', function (s) {
        if (s.val() === true) {
          d.ref(ROOMS + code + '/players/' + uidCache).onDisconnect().remove();
        }
      });
    } catch (e) {}
  }

  global.MCNet = {
    ready: ready,
    uid: uid,
    now: now,
    familyBest: familyBest,
    submit: submit,
    newSeed: newSeed,
    safeCode: safeCode,
    createRoom: createRoom,
    joinRoom: joinRoom,
    watchRoom: watchRoom,
    patch: patch,
    remove: remove,
    leave: leave,
    armPresence: armPresence
  };
})(window);
