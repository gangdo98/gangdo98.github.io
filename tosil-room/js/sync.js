/* 토실이네 집 3D 꾸미기 — 배치 실시간 동기화
   ─ 가족 Firebase(tosil-family) Realtime Database · 익명 로그인
   ─ 저장 위치: tosil_story/playroom/roomLayouts
        current        지금 배치 (두 폰이 실시간으로 같은 화면)
        saved/{id}     「이 배치 저장」으로 남긴 저장화면 목록
   ─ 보안 규칙이 `tosil_story/playroom` 아래만 열어 두고 있어서 `home` 대신 이 경로를 쓴다.
   ─ 연결이 안 되면 이 폰(localStorage)에만 저장하고, 상태 표시만 가볍게 바꾼다. */

const FB_CONFIG = {
  apiKey: 'AIzaSyCvKMCwlJ-C0hgNQU_9mdWckhWciYa49js',
  authDomain: 'tosil-family.firebaseapp.com',
  databaseURL: 'https://tosil-family-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'tosil-family',
  storageBucket: 'tosil-family.firebasestorage.app',
  messagingSenderId: '1017568368990',
  appId: '1:1017568368990:web:f6a30f86556847b01957cf',
};

const BASE = 'tosil_story/playroom/roomLayouts';
const PUSH_DELAY = 700;

export function createLayoutSync(opts) {
  const o = opts || {};
  const api = {
    status: 'off',
    ready: false,
    list: () => Object.values(saved).sort((a, b) => (b.at || 0) - (a.at || 0)),
    debug: () => ({ status: api.status, ready: api.ready, lastPushedAt, firstSnap, applyingRemote, uid }),
    start,
    markChanged,
    cancelPending,
    saveAs,
    remove,
    onSaved,
  };

  let db = null;
  let uid = null;
  let curRef = null;
  let saved = {};
  let savedCb = null;
  let pushTimer = null;
  let lastPushedAt = 0;
  let applyingRemote = false;
  let firstSnap = true;

  function setStatus(s, text) {
    api.status = s;
    if (o.onStatus) o.onStatus(s, text);
  }

  function start() {
    if (!window.firebase || typeof window.firebase.database !== 'function') {
      setStatus('off', '이 폰에만 저장');
      return;
    }
    let app;
    try {
      app = window.firebase.apps && window.firebase.apps.length
        ? window.firebase.app() : window.firebase.initializeApp(FB_CONFIG);
      db = window.firebase.database(app);
    } catch (e) {
      setStatus('fail', '연결 실패 · 이 폰에 저장');
      return;
    }
    setStatus('wait', '연결 중 · 이 폰에 저장');

    db.ref('.info/connected').on('value', (snap) => {
      const on = snap.val() === true;
      if (on) setStatus('on', '부부 실시간 동기화 중');
      else setStatus('wait', '연결 대기 · 이 폰에 저장');
    });

    const auth = window.firebase.auth ? window.firebase.auth(app) : null;
    const afterAuth = () => {
      api.ready = true;
      subscribe();
    };
    if (auth) {
      if (auth.currentUser && auth.currentUser.uid) { uid = auth.currentUser.uid; afterAuth(); }
      else {
        auth.signInAnonymously().then((cred) => {
          uid = (cred && cred.user && cred.user.uid) || null;
          afterAuth();
        }).catch((err) => {
          console.warn('[tosil-room] 익명 로그인 실패', err && err.code);
          setStatus('fail', '연결 실패 · 이 폰에 저장');
          api.ready = false;
        });
      }
    } else {
      afterAuth();
    }
  }

  function subscribe() {
    curRef = db.ref(BASE + '/current');
    curRef.on('value', (snap) => {
      const v = snap.val();
      const remoteAt = (v && v.at) || 0;
      if (!v || !Array.isArray(v.items)) {
        // 서버가 비어 있으면 이 폰 배치를 올려 둔다 (최초 1회)
        if (firstSnap) { firstSnap = false; pushNow(); }
        else firstSnap = false;
        return;
      }
      firstSnap = false;
      if (remoteAt && remoteAt <= lastPushedAt) return;   // 내가 방금 올린 값
      applyingRemote = true;
      try {
        if (o.onRemoteItems) o.onRemoteItems(v.items, v);
      } finally {
        setTimeout(() => { applyingRemote = false; }, 0);
      }
    }, (err) => {
      console.warn('[tosil-room] 배치 구독 실패', err && err.code);
      setStatus('fail', '연결 실패 · 이 폰에 저장');
    });

    db.ref(BASE + '/saved').on('value', (snap) => {
      const val = snap.val() || {};
      const next = {};
      Object.keys(val).forEach((k) => {
        const v = val[k];
        if (v && Array.isArray(v.items)) {
          next[k] = { id: k, name: v.name || '저장한 배치', at: v.at || 0, items: v.items };
        }
      });
      saved = next;
      if (savedCb) savedCb(api.list());
    }, () => {});
  }

  /* 이 폰에서 배치가 바뀌면 조용히 올려 둔다 */
  function markChanged() {
    if (!api.ready || applyingRemote) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(pushNow, PUSH_DELAY);
  }

  function pushNow() {
    if (!curRef || !o.pack) return;
    const at = Date.now();
    lastPushedAt = at;
    curRef.set({ at, by: uid || 'anon', items: o.pack() }).catch((err) => {
      console.warn('[tosil-room] 배치 저장 실패', err && err.code);
      setStatus('fail', '연결 실패 · 이 폰에 저장');
    });
  }

  /* 저장하지 않고 페이지를 떠날 때 대기 중인 업로드를 취소 */
  function cancelPending() {
    clearTimeout(pushTimer);
    pushTimer = null;
  }

  function saveAs(name) {
    if (!db || !api.ready) return Promise.reject(new Error('offline'));
    const id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const rec = { id, name: String(name || '').slice(0, 40) || '저장한 배치', at: Date.now(), by: uid || 'anon', items: o.pack() };
    return db.ref(BASE + '/saved/' + id).set(rec).then(() => rec);
  }

  function remove(id) {
    if (!db || !api.ready) return Promise.reject(new Error('offline'));
    return db.ref(BASE + '/saved/' + id).remove();
  }

  function onSaved(cb) { savedCb = cb; if (cb) cb(api.list()); }

  return api;
}
