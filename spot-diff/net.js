/* 그냥 틀린그림찾기 — 진행 저장 동기화 (Firebase Realtime Database)
   HIT STAY, 달라진 그림 찾기와 같은 프로젝트(tosil-story)의 `tosil_story/spotdiff/progress` 를 씁니다.
   두 폰이 같은 칸(family)을 읽고 쓰므로, 더 많이 통과한 기록이 이깁니다. */
(function (global) {
  'use strict';
  var PATH = 'tosil_story/spotdiff/progress/family';
  var FB_CONFIG = {
    apiKey: 'AIzaSyCgZ6AYYIxzbEe135USUhTX_pB684zita8',
    authDomain: 'tosil-story.firebaseapp.com',
    databaseURL: 'https://tosil-story-default-rtdb.firebaseio.com',
    projectId: 'tosil-story',
    storageBucket: 'tosil-story.firebasestorage.app',
    messagingSenderId: '407302916302',
    appId: '1:407302916302:web:f62c3acaea531fae18689f'
  };
  var dbCache = null;

  function db() {
    if (dbCache) return dbCache;
    if (!global.firebase || typeof global.firebase.database !== 'function') return null;
    try {
      var app = global.firebase.apps && global.firebase.apps.length
        ? global.firebase.app() : global.firebase.initializeApp(FB_CONFIG);
      dbCache = global.firebase.database(app);
    } catch (e) { dbCache = null; }
    return dbCache;
  }

  global.SDNet = {
    available: function () { return !!db(); },
    pull: function () {
      var d = db();
      if (!d) return Promise.resolve(null);
      return d.ref(PATH).once('value').then(function (s) { return s.val() || null; })
        .catch(function () { return null; });
    },
    push: function (data) {
      var d = db();
      if (!d) return Promise.resolve(false);
      return d.ref(PATH).set(data).then(function () { return true; }).catch(function () { return false; });
    },
    watch: function (cb) {
      var d = db();
      if (!d) return;
      d.ref(PATH).on('value', function (s) { cb(s.val() || null); }, function () { });
    },
    PATH: PATH
  };
})(window);
