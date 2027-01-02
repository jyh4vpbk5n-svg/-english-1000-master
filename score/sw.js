/* 트리니티스코어 (TrinityScore) 서비스 워커 — 오프라인 캐시 + 공유 받기 (v19: v18 유지 + 전체 화면·분할화면 두 손가락 핀치 줌)
   v19: 전체 화면·일반 열람·분할화면에서 두 손가락 핀치 임시 확대(1.0~3.5×)+팬·미니 배지 복귀 — 캐시만 v19 로 올린다.
   v18: 안드로이드 크롬 PWA 공유 시트 「공유 → 트리니티스코어」로 받은 PDF·이미지를
        POST ./?share-target=1 에서 잡아 별도 IndexedDB(trinity_share_inbox_v1 / pending)에 넣고
        303 리다이렉트 ./?shared=1 로 보낸다(새로고침 때 POST 재전송 없음). 악보·필기 DB(앱 본체의 IndexedDB)는 건드리지 않는다. */
const CACHE = 'trinityscore-v19';
const ASSETS = [
  './', 'index.html', 'styles.css?v=19', 'app.js?v=19', 'manifest.json',
  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'vendor/pdf.min.js', 'vendor/pdf.worker.min.js',
  'demo/page1.png', 'demo/page2.png', 'demo/page3.png'
];

/* ---- v18: 공유 받기 인박스 (앱의 악보 DB와 분리된 작은 IndexedDB) ---- */
const SHARE_INBOX_DB = 'trinity_share_inbox_v1';
const SHARE_INBOX_STORE = 'pending';
const SHARE_FIELD = 'score_files';

function shareInboxOpen() {
  return new Promise((resolve, reject) => {
    const rq = indexedDB.open(SHARE_INBOX_DB, 1);
    rq.onupgradeneeded = () => {
      const d = rq.result;
      if (!d.objectStoreNames.contains(SHARE_INBOX_STORE)) d.createObjectStore(SHARE_INBOX_STORE, { keyPath: 'id', autoIncrement: true });
    };
    rq.onsuccess = () => resolve(rq.result);
    rq.onerror = () => reject(rq.error);
  });
}
async function shareInboxSave(files) {
  const inbox = await shareInboxOpen();
  try {
    await new Promise((resolve, reject) => {
      const tx = inbox.transaction(SHARE_INBOX_STORE, 'readwrite');
      const st = tx.objectStore(SHARE_INBOX_STORE);
      const now = Date.now();
      files.forEach((f, i) => st.add({
        name: f.name || ('공유 악보 ' + (i + 1)),
        type: f.type || '',
        lastModified: f.lastModified || now,
        blob: f,
        addedAt: now + i
      }));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally { try { inbox.close(); } catch (e) {} }
}
async function handleShareTarget(req) {
  try {
    const form = await req.formData();
    const raw = [...form.getAll(SHARE_FIELD), ...form.getAll('files')];
    const files = []; const seen = new Set();
    for (const v of raw) {
      if (!v || typeof v === 'string' || typeof v.arrayBuffer !== 'function') continue;
      if (seen.has(v)) continue;
      seen.add(v);
      if (!v.size) continue;            // 빈 파일 입력칸(0바이트)은 무시
      files.push(v);
    }
    if (files.length) await shareInboxSave(files);
  } catch (err) {
    // 본문을 읽지 못해도 POST 를 붙잡지 않고 ?shared=1 로 보낸다 — 인박스가 비어 있으면 앱이 조용히 넘어간다
  }
  return Response.redirect(new URL('./?shared=1', self.registration.scope).href, 303);
}
function isShareTargetPost(req, url) {
  if (req.method !== 'POST') return false;
  if (url.searchParams.get('share-target') !== '1') return false;
  const scope = new URL(self.registration.scope);
  return url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(ASSETS.map((u) => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (e) => {
  // v18: 우리 앱의 옛 캐시(trinityscore-*)만 정리한다. 같은 출처의 다른 앱(루트 슈퍼보카 등) 캐시와
  //      사용자 악보·필기 IndexedDB(앱 본체의 DB)는 절대 건드리지 않는다.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.indexOf('trinityscore-') === 0).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // v18: 공유 시트 → POST ./?share-target=1 (scope 안) → 인박스 저장 후 303 ./?shared=1
  if (isShareTargetPost(req, url)) {
    e.respondWith(handleShareTarget(req));
    return;
  }
  if (req.method !== 'GET') return;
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
