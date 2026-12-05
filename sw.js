/* 서비스 워커 — 토실이네 포털
   이 워커는 자기 사이트(portal) 안의 같은 출처 GET 요청만 다룹니다.
   네트워크가 되면 최신본을 받아 캐시를 갱신하고(느리면 2.5초 뒤 캐시로 먼저 띄움),
   오프라인이면 캐시로 답합니다. 설치 시점에 화면 자산을 전부 미리 받아 두므로
   첫 방문 한 번이면 비행기 모드에서도 열립니다.
   - 캐시 조회는 ignoreSearch (버전 쿼리 ?v= 가 달라도 같은 파일로 봄)
   - navigate 는 주소 모양(/, /index.html, #hash, ?v=...)과 무관하게 index.html 로 폴백
   - 외부(Firebase·폰트·CDN·지도 타일)는 손대지 않고 그대로 통과 */
'use strict';

const SITE = 'portal';
const VERSION = '2026-12-05c';
const CACHE = 'tosil-pwa-' + SITE + '-' + VERSION;
const LEGACY = ['tosil-pwa-2026-11-29a', 'tosil-pwa-2026-11-29b', 'tosil-pwa-2026-11-29c', 'tosil-pwa-2026-11-29d', 'tosil-pwa-2026-11-29e', 'tosil-pwa-2026-11-30a', 'tosil-pwa-2026-11-30b', 'tosil-pwa-2026-11-30c', 'tosil-pwa-2026-11-30d', 'tosil-pwa-2026-11-30e', 'tosil-pwa-2026-11-30f', 'tosil-pwa-2026-11-30g', 'tosil-pwa-2026-11-30n', 'tosil-pwa-2026-12-01a', 'tosil-pwa-2026-12-01b', 'tosil-pwa-2026-12-01c', 'tosil-pwa-2026-12-01d', 'tosil-pwa-2026-12-01e', 'tosil-pwa-2026-12-01f', 'tosil-pwa-2026-12-01g', 'tosil-pwa-2026-12-01h', 'tosil-pwa-2026-12-01i', 'tosil-pwa-2026-12-01j', 'tosil-pwa-2026-12-01k', 'tosil-pwa-2026-12-01l', 'tosil-pwa-2026-12-01m', 'tosil-pwa-2026-12-01n', 'tosil-pwa-2026-12-01o', 'tosil-pwa-2026-12-01p', 'tosil-pwa-2026-12-01q', 'tosil-pwa-2026-12-01r', 'tosil-pwa-2026-12-01s', 'tosil-pwa-2026-12-01t', 'tosil-pwa-2026-12-01u', 'tosil-pwa-2026-12-01v', 'tosil-pwa-2026-12-01w', 'tosil-pwa-2026-12-01x', 'tosil-pwa-2026-12-01z', 'tosil-pwa-2026-12-01aa', 'tosil-pwa-2026-12-01ab', 'tosil-pwa-2026-12-01ac', 'tosil-pwa-2026-12-01ad', 'tosil-pwa-2026-12-01ae', 'tosil-pwa-2026-12-01af', 'tosil-pwa-2026-12-01ag', 'tosil-pwa-2026-12-01ah', 'tosil-pwa-2026-12-01ai', 'tosil-pwa-2026-12-01aj', 'tosil-pwa-2026-12-01ao', 'tosil-pwa-2026-12-01ap', 'tosil-pwa-2026-12-01aq', 'tosil-pwa-2026-12-01ar', 'tosil-pwa-2026-12-01as', 'tosil-pwa-2026-12-01at', 'tosil-pwa-2026-12-01au', 'tosil-pwa-2026-12-01av', 'tosil-pwa-2026-12-01aw', 'tosil-pwa-2026-12-01ax', 'tosil-pwa-2026-12-01ay', 'tosil-pwa-2026-12-01az', 'tosil-pwa-2026-12-01ba', 'tosil-pwa-2026-12-01bb', 'tosil-pwa-2026-12-01bc', 'tosil-pwa-2026-12-01bd', 'tosil-pwa-2026-12-01be', 'tosil-pwa-2026-12-01bf', 'tosil-pwa-2026-12-01bg', 'tosil-pwa-2026-12-01bh', 'tosil-pwa-2026-12-01bi', 'tosil-pwa-2026-12-01bj', 'tosil-pwa-2026-12-01bk', 'tosil-pwa-2026-12-02a', 'tosil-pwa-2026-12-02b', 'tosil-pwa-2026-12-02c', 'tosil-pwa-2026-12-02d', 'tosil-pwa-2026-12-02e', 'tosil-pwa-2026-12-02f', 'tosil-pwa-2026-12-02g', 'tosil-pwa-2026-12-02h', 'tosil-pwa-2026-12-02i', 'tosil-pwa-2026-12-02j', 'tosil-pwa-2026-12-02k', 'tosil-pwa-2026-12-02r', 'tosil-pwa-2026-12-02s', 'tosil-pwa-2026-12-02t', 'tosil-pwa-2026-12-03ak'];
/*
 * 다른 저장소에서 따로 배포되는 사이트. 내 캐시·화면 틀로 가로채지 않고
 * 네트워크로 그대로 넘긴다(느린 회선에서 포털 화면이 대신 뜨는 일을 막는다).
 */
const PASSTHROUGH = [
  '/tosil-dailystory_muse',
];

function isPassthrough(pathname) {
  for (let i = 0; i < PASSTHROUGH.length; i += 1) {
    const base = PASSTHROUGH[i];
    if (pathname === base || pathname.indexOf(base + '/') === 0) return true;
  }
  return false;
}

const SITE_BASE = new URL('./', self.location.href).pathname;   /* 예: '/', '/fukuoka-trip/' */
const NET_TIMEOUT = 3500;

/* 설치할 때 무조건 받아 두는 화면 자산 (없는 파일은 건너뜀) */
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './daily/index.html',
  './before-birth/index.html',
  './after-birth/index.html',
  './budget/index.html',
  './budget/manifest.webmanifest',
  './budget/styles.css?v=20261205b',
  './budget/app.js?v=20261205a',
  './assets/tosili/poses-100/052.png',
  './assets/groups.css?v=20261203c',
  './assets/tosili/poses-100/037.png',
  './assets/tosili/poses-100/085.png',
  './assets/tosili/poses-100/011.png',
  './assets/tosili/poses-100/002.png',
  './assets/tosili/poses-100/095.png',
  './assets/tosili/poses-100/049.png',
  './assets/tosili/poses-100/050.png',
  './assets/tosili/poses-100/053.png',
  './assets/tosili/poses-100/088.png',
  './assets/tosili/poses-100/043.png',
  './assets/order.js?v=20261203c',
  './assets/refresh.js?v=20261205b',
  './assets/tosili/poses-100/030.png',
  './assets/tosili/poses-100/048.png',
  './assets/tosili/poses-100/080.png',
  './assets/tosili/poses-100/096.png',
  './prenatal/index.html',
  './prenatal/manifest.webmanifest',
  './prenatal/styles.css?v=20261203a',
  './prenatal/data.js?v=20261203a',
  './prenatal/app.js?v=20261203a',
  './support-care/index.html',
  './support-care/manifest.webmanifest',
  './support-care/styles.css?v=20261203a',
  './support-care/app.js?v=20261203b',
  './styles.css?v=20261203b',
  './assets/banner-fukuoka-v2.jpg',
  './assets/banner-fukuoka-v2.webp',
  './assets/banner-tosil.jpg',
  './assets/banner-tosil.webp',
  './assets/banner-home.jpg',
  './assets/banner-home.webp',
  './assets/banner-timeline.jpg',
  './assets/banner-timeline.webp',
  './assets/banner-playroom.jpg',
  './assets/banner-playroom.webp',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './fukuoka-trip/index.html',
  './fukuoka-trip/manifest.webmanifest',
  './fukuoka-trip/styles.css?v=20261203f',
  './fukuoka-trip/app.js?v=20261203f',
  './fukuoka-trip/data/trip.json',
  './fukuoka-trip/assets/og-image.jpg',
  './fukuoka-trip/assets/banner-fukuoka.jpg',
  './fukuoka-trip/vendor/leaflet.css',
  './fukuoka-trip/vendor/leaflet.js',
  './tosil-home/index.html',
  './tosil-home/manifest.webmanifest',
  './tosil-home/styles.css?v=20261203f',
  './tosil-home/data.js?v=20261203f',
  './tosil-home/app.js?v=20261203f',
  './tosil-home/assets/banner-home.jpg',
  './tosil-story/index.html',
  './tosil-story/manifest.webmanifest',
  './tosil-story/styles.css?v=20261203f',
  './tosil-story/friend-list.js?v=20261203f',
  './tosil-story/app.js?v=20261203f',
  './tosil-story/assets/banner-tosil.jpg',
  './timeline/index.html',
  './timeline/manifest.webmanifest',
  './timeline/styles.css?v=20261203c',
  './timeline/app.js?v=20261203c',
  './timeline/data/timeline.json?v=20261128a',
  './timeline/assets/banner-timeline.jpg',
  './playroom/index.html',
  './playroom/games.html',
  './playroom/games.webmanifest',
  './playroom/manifest.webmanifest',
  './playroom/styles.css?v=20261203d',
  './playroom/assets/banner-playroom.jpg',
  './playroom/data.js?v=20261203f',
  './playroom/gameorder.js?v=20261203f',
  './playroom/assets/game-shooter.webp',
  './playroom/assets/game-memory-card.webp',
  './playroom/assets/game-hit-stay.webp',
  './playroom/assets/game-find-diff.webp',
  './playroom/assets/game-spot-diff.webp',
  './memory-card/index.html',
  './memory-card/styles.css?v=20261203f',
  './memory-card/data.js?v=20261203f',
  './memory-card/net.js?v=20261203f',
  './memory-card/game.js?v=20261203f',
  './memory-card/img/i01-bottle.webp',
  './memory-card/img/i02-stroller.webp',
  './memory-card/img/i03-carseat.webp',
  './memory-card/img/i04-pacifier.webp',
  './memory-card/img/i05-rattle.webp',
  './memory-card/img/i06-bib.webp',
  './memory-card/img/i07-diaper.webp',
  './memory-card/img/i08-onesie.webp',
  './memory-card/img/i09-socks.webp',
  './memory-card/img/i10-formula.webp',
  './memory-card/img/t00-smile.webp',
  './memory-card/img/t01-heart.webp',
  './memory-card/img/t02-sleepy.webp',
  './memory-card/img/t03-surprised.webp',
  './memory-card/img/t04-wink.webp',
  './memory-card/img/t05-hungry.webp',
  './memory-card/img/t06-angry.webp',
  './memory-card/img/t07-teary.webp',
  './memory-card/img/t08-cheer.webp',
  './memory-card/img/t09-laugh.webp',
  './memory-card/img/t10-sunglasses.webp',
  './memory-card/img/t11-shy.webp',
  './memory-card/icon-192.png',
  './spot-diff/index.html',
  './spot-diff/styles.css?v=20261203f',
  './spot-diff/scenes.js?v=20261203f',
  './spot-diff/game.js?v=20261203f',
  './spot-diff/net.js?v=20261203f',
  './shooter/index.html',
  './shooter/styles.css?v=20261203f',
  './shooter/net.js?v=20261203f',
  './shooter/game.js?v=20261203f',
  './shooter/img/tosil-plane.webp',
  './shooter/img/hero.webp',
  './shooter/assets/tosili-pilot-mint.png',
  './shooter/assets/tosili-pilot-blue.png',
  './shooter/assets/tosili-pilot-red.png',
  './shooter/assets/tosili-top-mint.png',
  './shooter/assets/tosili-top-blue.png',
  './shooter/assets/tosili-top-red.png',
  './playroom/app.js?v=20261203d',
  './assets/tosili/celebrate.js?v=20261203g',
  './emoticon/index.html',
  './emoticon/manifest.webmanifest',
  './emoticon/styles.css?v=20261205b',
  './emoticon/app.js?v=20261205b',
  './emoticon/icon-192.png',
  './emoticon/icon-512.png',
  './emoticon/apple-touch-icon.png',
  './playroom/assets/game-jump-action.webp',
  './jump-action/index.html',
  './jump-action/manifest.webmanifest',
  './jump-action/styles.css?v=20261203f',
  './jump-action/net.js?v=20261203f',
  './jump-action/art.js?v=20261203f',
  './jump-action/game.js?v=20261203f',
  './jump-action/icon-192.png',
  './jump-action/img/tosili/p-stand.webp',
  './jump-action/img/tosili/p-run.webp',
  './jump-action/img/tosili/p-run1.webp',
  './jump-action/img/tosili/p-run2.webp',
  './jump-action/img/tosili/p-jump.webp',
  './jump-action/img/tosili/p-fall.webp',
  './jump-action/img/tosili/p-crouch.webp',
  './jump-action/img/tosili/p-pound.webp',
  './jump-action/img/tosili/p-hurt.webp',
  './jump-action/img/tosili/p-cheer.webp',
  './jump-action/img/tosili/p-fire.webp',
  './jump-action/img/tosili/f-normal.webp',
  './jump-action/img/tosili/f-joy.webp',
  './jump-action/img/tosili/f-hurt.webp',
  './jump-action/img/tosili/f-star.webp',
  './jump-action/img/tosili/f-fire.webp',
  './defense/index.html',
  './defense/manifest.webmanifest',
  './defense/styles.css?v=20261203f',
  './defense/net.js?v=20261203f',
  './defense/game.js?v=20261203f',
  './defense/img/hero.webp',
  './defense/img/tosili.webp',
  './defense/img/tosili2.webp',
  './defense/img/paci.webp',
  './defense/img/bottle.webp',
  './defense/img/rattle.webp',
  './defense/img/carseat.webp',
  './defense/img/stroller.webp',
  './defense/img/mob-normal.webp',
  './defense/img/mob-fast.webp',
  './defense/img/mob-tank.webp',
  './defense/img/mob-boss.webp',
  './defense/icon-192.png',
  './playroom/assets/game-defense.webp',
  './playroom/assets/game-tosildoku.webp',
  './playroom/assets/game-pocket-sort.webp',
  './playroom/assets/game-sudoku.webp',
  './playroom/assets/game-nonogram.webp',
  './pocket-sort/index.html',
  './pocket-sort/manifest.webmanifest',
  './pocket-sort/styles.css?v=20261203f',
  './pocket-sort/levels.js?v=20261203f',
  './pocket-sort/net.js?v=20261203f',
  './pocket-sort/game.js?v=20261203f',
  './pocket-sort/img/tosili.webp',
  './pocket-sort/img/tosili-cell.webp',
  './pocket-sort/icon-192.png',
  './pocket-sort/icon-512.png',
  './pocket-sort/apple-touch-icon.png',
  './tosildoku/index.html',
  './tosildoku/manifest.webmanifest',
  './tosildoku/styles.css?v=20261203f',
  './tosildoku/net.js?v=20261203f',
  './tosildoku/levels.js?v=20261203f',
  './tosildoku/game.js?v=20261203f',
  './tosildoku/img/tosili.webp',
  './tosildoku/img/tosili-cell.webp',
  './tosildoku/icon-192.png',
  './tosildoku/icon-512.png',
  './tosildoku/apple-touch-icon.png',
  './sudoku/index.html',
  './sudoku/manifest.webmanifest',
  './sudoku/styles.css?v=20261203f',
  './sudoku/data.js?v=20261203f',
  './sudoku/engine.js?v=20261203f',
  './sudoku/net.js?v=20261203f',
  './sudoku/game.js?v=20261203f',
  './sudoku/img/tosili.webp',
  './sudoku/img/tosili-cell.webp',
  './sudoku/icon-192.png',
  './sudoku/icon-512.png',
  './sudoku/apple-touch-icon.png',
  './nonogram/index.html',
  './nonogram/manifest.webmanifest',
  './nonogram/styles.css?v=20261203f',
  './nonogram/puzzles-data.js?v=20261203f',
  './nonogram/net.js?v=20261203f',
  './nonogram/game.js?v=20261203f',
  './nonogram/img/hero.webp',
  './nonogram/icon-192.png',
  './nonogram/icon-512.png',
  './nonogram/apple-touch-icon.png'
];

/* 하위 사이트 주소 → 그 사이트 index.html */
const SUBPAGES = [
  '/fukuoka-trip/',
  '/tosil-home/',
  '/tosil-story/',
  '/timeline/',
  '/playroom/',
  '/emoticon/',
  '/find-diff/',
  '/spot-diff/',
  '/memory-card/',
  '/shooter/',
  '/jump-action/',
  '/defense/',
  '/tosildoku/',
  '/pocket-sort/',
  '/sudoku/',
  '/nonogram/',
  '/budget/',
];

const OFFLINE_HTML = `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>토실이네 포털 · 오프라인</title><style>
html,body{margin:0;height:100%;background:#FAF7F1;color:#3B342C;
font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}
main{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;
gap:14px;padding:32px;text-align:center}
h1{font-size:17px;margin:0;letter-spacing:-.01em}
p{margin:0;font-size:13px;line-height:1.65;color:#7A6E62;max-width:17em}
button{margin-top:6px;padding:11px 22px;border:0;border-radius:999px;background:#3B342C;color:#FAF7F1;
font-size:13px;font-weight:600;font-family:inherit}
</style></head><body><main>
<h1>토실이네 포털</h1>
<p>아직 이 화면을 저장하지 못했어요. 인터넷이 연결된 상태에서 한 번 열어 두면 다음부터는 오프라인에서도 열립니다.</p>
<button onclick="location.reload()">다시 열기</button>
</main></body></html>`;

/* ── 설치: 화면 자산 프리캐시 ───────────────────────────── */
self.addEventListener('install', function (event) {
  event.waitUntil((async function () {
    const cache = await caches.open(CACHE);
    await Promise.all(CORE.map(async function (url) {
      try {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (res && (res.ok || res.type === 'opaque')) await cache.put(url, res);
      } catch (e) { /* 하나 실패해도 설치는 계속 (다음 방문 때 CACHE_URLS 로 보충) */ }
    }));
    await self.skipWaiting();
  })());
});

/* ── 활성화: 이 사이트의 옛 캐시만 정리 ─────────────────── */
self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    const keys = await caches.keys();
    await Promise.all(keys.map(function (key) {
      if (key.indexOf('tosil-pwa-' + SITE + '-') === 0 && key !== CACHE) return caches.delete(key);
      if (LEGACY.indexOf(key) !== -1) return caches.delete(key);
    }));
    await self.clients.claim();
  })());
});

/* ── 캐시 조회 도우미 ──────────────────────────────── */
async function cacheLookup(request) {
  const cache = await caches.open(CACHE);
  let hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  /* 내 캐시에 없으면 다른 사이트(포털 ↔ 하위 사이트) 캐시까지 뒤진다 */
  try { hit = await caches.match(request, { ignoreSearch: true }); } catch (e) { hit = null; }
  return hit || null;
}

async function matchUrl(url) {
  const cache = await caches.open(CACHE);
  let hit = await cache.match(url, { ignoreSearch: true });
  if (hit) return hit;
  try { hit = await caches.match(url, { ignoreSearch: true }); } catch (e) { hit = null; }
  return hit || null;
}

/* 이 주소를 요청하면 어떤 index.html 을 돌려줄지 */
function shellFor(pathname) {
  for (let i = 0; i < SUBPAGES.length; i += 1) {
    const base = SUBPAGES[i];
    if (pathname === base || pathname === base.replace(/\/$/, '') || pathname.indexOf(base) === 0) {
      return './' + base.replace(/^\//, '') + 'index.html';
    }
  }
  if (pathname === SITE_BASE || pathname === SITE_BASE.replace(/\/$/, '') ||
      pathname === SITE_BASE + 'index.html' || pathname.indexOf(SITE_BASE) === 0) {
    return './index.html';
  }
  return null;
}

/* ── 네트워크 우선 + 캐시 폴백 ─────────────────────────── */
async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  let fresh = request;
  try { fresh = new Request(request, { cache: 'no-cache' }); } catch (e) { fresh = request; }

  const netPromise = fetch(fresh).then(function (res) {
    if (res && res.ok && res.type === 'basic') {
      cache.put(request, res.clone()).catch(function () {});
    }
    return res;
  });
  netPromise.catch(function () {});

  let timer = null;
  try {
    const res = await Promise.race([
      netPromise,
      new Promise(function (_, reject) { timer = setTimeout(function () { reject(new Error('slow')); }, NET_TIMEOUT); })
    ]);
    if (timer) clearTimeout(timer);
    return res;
  } catch (err) {
    if (timer) clearTimeout(timer);
    const cached = await cacheLookup(request);
    if (cached) return cached;
    if (request.mode === 'navigate') {
      const shell = shellFor(new URL(request.url).pathname);
      if (shell) {
        const html = await matchUrl(shell);
        if (html) return html;
      }
      /* 캐시에 화면 틀이 아직 없으면(처음 방문·설치 직후) 조금 더 기다린다.
         느린 회선에서 포털 화면이 대신 뜨는 일을 막는다. */
      try {
        const late = await Promise.race([
          netPromise,
          new Promise(function (_, reject) { setTimeout(function () { reject(new Error('late')); }, NET_TIMEOUT * 3); })
        ]);
        if (late) return late;
      } catch (e2) { }
    }
    return null;
  }
}

/* ── 화면이 넘겨준 자원 보충 캐시 ───────────────────────── */
self.addEventListener('message', function (event) {
  const data = event.data;
  if (!data || data.type !== 'CACHE_URLS' || !Array.isArray(data.urls)) return;
  event.waitUntil((async function () {
    const cache = await caches.open(CACHE);
    const urls = data.urls.slice(0, 80);
    await Promise.all(urls.map(async function (url) {
      try {
        const hit = await cache.match(url, { ignoreSearch: true });
        if (hit) return;
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (res && (res.ok || res.type === 'opaque')) await cache.put(url, res);
      } catch (e) {}
    }));
  })());
});

/* ── 요청 가로채기 ──────────────────────────────────── */
self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;      /* 외부 요청(Firebase·폰트·CDN·타일)은 그대로 */
  if (url.pathname.endsWith('/sw.js')) return;          /* 워커 스크립트 자체는 통과 */
  if (isPassthrough(url.pathname)) return;              /* 다른 저장소에서 배포한 하위 사이트는 그대로 */
  if (request.headers.get('range')) return;             /* 부분 요청(영상 등)은 통과 */

  event.respondWith((async function () {
    const res = await networkFirst(request);
    if (res) return res;
    if (request.mode === 'navigate') {
      return new Response(OFFLINE_HTML, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
      });
    }
    return new Response('', { status: 504, statusText: 'Offline' });
  })());
});
