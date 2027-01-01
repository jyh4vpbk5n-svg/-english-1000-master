/* 트리니티스코어 (TrinityScore) 서비스 워커 — 오프라인 캐시 (v12: 640px 연결요소 잉크/음표 경계(작은 글씨·라벨 안 잘림)+안전 패드·문서 전체/현재 페이지 크기 조절(0~200%)·단순화한 조정 팝오버·세부 조정 접기) */
const CACHE = 'trinityscore-v12';
const ASSETS = [
  './', 'index.html', 'styles.css?v=12', 'app.js?v=12', 'manifest.json',
  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'vendor/pdf.min.js', 'vendor/pdf.worker.min.js',
  'demo/page1.png', 'demo/page2.png', 'demo/page3.png'
];
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(ASSETS.map((u) => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // HTML/스크립트/스타일은 네트워크 우선(최신 UI 반영), 나머지는 캐시 우선
  const isApp = req.mode === 'navigate' || /\.(html|css|js)$/.test(url.pathname);
  if (isApp) {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined)))
    );
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => { throw new Error('offline'); });
    })
  );
});
