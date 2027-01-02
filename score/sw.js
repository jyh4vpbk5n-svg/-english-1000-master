/* 트리니티스코어 (TrinityScore) 서비스 워커 — 오프라인 캐시 (v16: v15 기능 유지 + 전체 화면 상단 바 완전 제거(배경·블러 0), 전체 화면에서 바로 필기·필기바 최소화, 필기모드 임시 핀치 확대→오므리면 원래 크기 복귀, 필기 민감도 최대(첫 접촉 즉시 점 표시·팜 무시·좌표 캐시)) */
const CACHE = 'trinityscore-v16';
const ASSETS = [
  './', 'index.html', 'styles.css?v=16', 'app.js?v=16', 'manifest.json',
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
  // v14: 동일 출처 자산만 다룬다. 외부 CDN(MediaPipe WASM·모델 등)은 여기서 손대지 않고 브라우저에 그대로 맡긴다
  //      (설치·캐시를 깨뜨리지 않게 — 응답을 가로채지 않으므로 캐시되지 않는다).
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
