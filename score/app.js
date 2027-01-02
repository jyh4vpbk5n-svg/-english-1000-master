/* ==========================================================================
   트리니티스코어 (TrinityScore) v19 — 파이스코어 스타일 악보 뷰어
   미색 + 포레스트 그린 테마 · 서랍 보관함 · 책 표지 격자 · 열린 악보 탭 · 필기모드
   v16: 전체 화면 상단 바 완전 투명(배경·블러 0) · 전체 화면 바로 필기(미니 펜·필기바 자동 접기) ·
        필기모드 임시 핀치 확대/오므리면 복귀 · 필기 민감도 최대(즉시 점·팜 무시·좌표 캐시)
   v17: 전체 화면 상단 흐림 구역 회피 — iPadOS 26.1+ 상태바 아래 진행형 불투명/blur 존(맨 위 ~48px CSS: 상태바 0~24px + 페이드 ~24~48px)의
        반 정도(28px = 안전영역 24px + 4px)만큼 맨 위를 비워 오선 맨 윗줄이 그 안으로 깊이 들어가지 않게 한다(윗쪽 한정, 아래는 원래대로 꽉 채움)
   v18: 공유 받기 — 안드로이드 크롬 PWA 공유 시트 「공유 → 트리니티스코어」로 받은 PDF·이미지를
        서비스워커가 인박스(trinity_share_inbox_v1)에 넣고 ./?shared=1 로 보내면 자동으로 악보에 추가해 열어 준다.
        file_handlers(launchQueue) · 데스크톱/iPad 드래그 앤 드롭도 같은 가져오기 파이프라인으로 연결
   v19: 전체 화면·일반 열람·분할화면에서 두 손가락 핀치 줌 — 확대 잠금 ON 이어도 두 손가락 거리 변화가
        임계치(14px)를 넘으면 임시 확대(1.0~3.5×)+팬, 1.08× 이하로 오므리거나 미니 배지(1.5× · 원래대로)를
        누르면 저장된 크기로 복귀. 확대 중 한 손가락 드래그는 쪽 넘김이 아니라 악보 이동(팬),
        1.0× 복귀 후 탭(왼 28/가운데 44/오른 28%)·플릭 페이지 넘김 즉시 정상. 더블탭·미세 접촉·Ctrl+휠 오작동 차단은 유지.
        touch 이벤트 폴백(포인터 이벤트 없는 WebView) 포함
   ========================================================================== */
'use strict';

/* ------------------------------ helpers ------------------------------ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const $id = (x) => document.getElementById(x);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DPR = () => Math.min(window.devicePixelRatio || 1, 2.5);
const APP_URL = 'https://jyh4vpbk5n-svg.github.io/-english-1000-master/score/';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svgEsc = esc;

let toastTimer = null;
function toast(msg, ms = 2400) {
  const t = $id('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}
function stripExt(name) { return name.replace(/\.[^.]+$/, ''); }
function fmtTime(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
function fmtDate(ts) {
  if (!ts) return '-';
  const d = new Date(ts); const p = (n) => String(n).padStart(2, '0');
  const h = d.getHours(); const ampm = h < 12 ? '오전' : '오후'; const hh = h % 12 || 12;
  return `${d.getFullYear()}. ${p(d.getMonth() + 1)}. ${p(d.getDate())}. ${ampm} ${hh}:${p(d.getMinutes())}`;
}
function fmtDateShort(ts) {
  if (!ts) return '-';
  const d = new Date(ts); const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}. ${p(d.getMonth() + 1)}. ${p(d.getDate())}.`;
}
function fmtBytes(n) {
  if (!n && n !== 0) return '-';
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1048576).toFixed(1) + ' MB';
}
function downloadBlob(blob, name) {
  const a = document.createElement('a'); const url = URL.createObjectURL(blob);
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function safeName(s) { return String(s).replace(/[\\/:*?"<>|]/g, '_'); }

/* ------------------------------ pdf.js ------------------------------ */
if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
}

/* ------------------------------ IndexedDB ------------------------------ */
const DB_NAME = 'trinityscore-db';
let db = null;
const STORES = ['scores', 'files', 'annotations', 'meta', 'setlists'];

function openDB() {
  return new Promise((res, rej) => {
    const rq = indexedDB.open(DB_NAME, 1);
    rq.onupgradeneeded = (e) => {
      const d = e.target.result;
      STORES.forEach((s) => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: s === 'meta' ? 'k' : (s === 'annotations' || s === 'files') ? 'key' : 'id' }); });
    };
    rq.onsuccess = () => { db = rq.result; res(db); };
    rq.onerror = () => rej(rq.error);
  });
}
function dbReq(store, mode, fn) {
  return new Promise((res, rej) => {
    const tx = db.transaction(store, mode); const st = tx.objectStore(store); const rq = fn(st);
    rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
  });
}
const dbGet = (store, key) => dbReq(store, 'readonly', (s) => s.get(key));
const dbAll = (store) => dbReq(store, 'readonly', (s) => s.getAll());
const dbPut = (store, val) => dbReq(store, 'readwrite', (s) => s.put(val));
const dbDel = (store, key) => dbReq(store, 'readwrite', (s) => s.delete(key));

/* annotations cache: key `${scoreId}:${page}` -> {items:[]} */
const annCache = new Map();
const histCache = new Map();
async function getAnn(scoreId, p) {
  const key = scoreId + ':' + p;
  if (annCache.has(key)) return annCache.get(key);
  const rec = await dbGet('annotations', key);
  const ann = { key, items: (rec && rec.items) || [] };
  annCache.set(key, ann); return ann;
}
const saveTimers = new Map();
let sharePngCache = null;
function saveAnn(key) {
  sharePngCache = null;
  const ann = annCache.get(key); if (!ann) return;
  clearTimeout(saveTimers.get(key));
  saveTimers.set(key, setTimeout(async () => {
    saveTimers.delete(key);
    try { await dbPut('annotations', { key, items: ann.items }); } catch (e) { console.warn('save ann failed', e); }
  }, 250));
}
async function flushAnn(key) {
  const ann = annCache.get(key); if (!ann) return;
  clearTimeout(saveTimers.get(key));
  try { await dbPut('annotations', { key, items: ann.items }); } catch (e) {}
}
function hist(key) { if (!histCache.has(key)) histCache.set(key, { undo: [], redo: [] }); return histCache.get(key); }

/* ------------------------------ page caches ------------------------------ */
const pdfDocs = new Map();   // scoreId -> Promise<doc>
const pdfPages = new Map();  // scoreId:page -> {page, vp}
const imgBitmaps = new Map();// scoreId:page -> {bmp}

async function getPdfDoc(score) {
  if (!pdfDocs.has(score.id)) {
    const p = (async () => {
      const rec = await dbGet('files', score.id + ':0');
      const buf = await rec.blob.arrayBuffer();
      return await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
    })();
    pdfDocs.set(score.id, p);
    p.catch(() => pdfDocs.delete(score.id));
  }
  return pdfDocs.get(score.id);
}
async function getPdfPage(score, p) {
  const key = score.id + ':' + p;
  if (pdfPages.has(key)) { const v = pdfPages.get(key); pdfPages.delete(key); pdfPages.set(key, v); return v; }
  const doc = await getPdfDoc(score);
  const page = await doc.getPage(p + 1);
  const vp = page.getViewport({ scale: 1 });
  const o = { page, vp };
  pdfPages.set(key, o);
  while (pdfPages.size > 24) { const k = pdfPages.keys().next().value; pdfPages.delete(k); }
  return o;
}
async function getImageBitmap(score, p) {
  const key = score.id + ':' + p;
  if (imgBitmaps.has(key)) { const v = imgBitmaps.get(key); imgBitmaps.delete(key); imgBitmaps.set(key, v); return v.bmp; }
  const rec = await dbGet('files', key);
  if (!rec) throw new Error('파일을 찾을 수 없습니다: ' + key);
  const bmp = await loadImageBlob(rec.blob);
  imgBitmaps.set(key, { bmp });
  while (imgBitmaps.size > 24) { const k = imgBitmaps.keys().next().value; const o = imgBitmaps.get(k); imgBitmaps.delete(k); try { o.bmp.close(); } catch (e) {} }
  return bmp;
}
async function loadImageBlob(blob) {
  if (window.createImageBitmap) { try { return await createImageBitmap(blob); } catch (e) { /* fallback below */ } }
  return await new Promise((res, rej) => {
    const url = URL.createObjectURL(blob); const img = new Image();
    img.onload = () => { res(img); setTimeout(() => URL.revokeObjectURL(url), 10000); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('이미지 파일을 읽을 수 없습니다')); };
    img.decoding = 'async'; img.src = url;
  });
}
function getDims(score, p) {
  const d = score.pageDims && score.pageDims[p];
  return d && d.w ? d : { w: 1000, h: 1414 };
}
async function renderPageCanvas(score, p, canvas, pxW) {
  const dims = getDims(score, p);
  const pxH = Math.max(1, Math.round(pxW * dims.h / dims.w));
  if (canvas.width !== pxW || canvas.height !== pxH) { canvas.width = pxW; canvas.height = pxH; }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, pxW, pxH);
  if (score.kind === 'pdf') {
    const src = await getPdfPage(score, p);
    const scale = pxW / src.vp.width;
    const vp = src.page.getViewport({ scale });
    canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await src.page.render({ canvasContext: ctx, viewport: vp }).promise;
  } else {
    const bmp = await getImageBitmap(score, p);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, pxW, pxH);
  }
}
/* ==========================================================================
   v9 — 스마트 여백 자르기 (Smart Margin Crop)
   페이지를 저해상도(폭 240px)로 그려 '종이(배경)색과 다른 잉크 픽셀'의 경계 상자를 구한다.
   · 배경색은 모서리 4곳의 중앙값 → 순백색뿐 아니라 베이지·미색·회색 스캔 악보도 여백으로 판정
   · 가로/세로 줄에 잉크가 3px 미만인 점(작은 페이지 번호·푸터 가는 글씨·먼지)은 무시
   · 결과는 score.inkBoxes[p] (페이지 정규화 0..1) 에 캐싱해 다시 계산하지 않는다
   v10 — 여백 조절 0~160% + 위·아래 / 좌·우 더 자르기
   · 0~100%: v9와 같음(페이지 가장자리 → 잉크 경계, 제목·푸터 글씨 포함)
   · 100% 초과~160%: 잉크 상자 안쪽 '음표 영역(core)'까지 더 자른다.
     core = 가로로 페이지 절반 이상을 잇는 오선(음표) 띠의 위아래 경계 → 제목·푸터 글줄과
     그 안쪽 빈 여백이 빠지고 오선지가 화면을 채운다. core 를 찾지 못한 악보는 초과분만큼
     상·하·좌·우를 균일하게(쪽당 최대 14%) 더 자른다.
   · score.trimY(0~30%) / score.trimX(0~20%): 위·아래 / 좌·우를 독립적으로 더 자르는 미세 조정
   ========================================================================== */
const FULL_BOX = { x0: 0, y0: 0, x1: 1, y1: 1 };
const INK_LOWRES_W = 640;         // v12: 640px 한 번 렌더로 잉크 경계 + 음표 영역을 함께 검출
const CORE_LOWRES_W = 640;
const INK_BOX_V = 5;              // v15: 테두리선·스캔 프레임·가장자리 그림자를 걸러내는 연결요소 경계(v4 유지 + 가장자리 띠 판별) — 값을 올려 기존 악보도 자동 재측정
const SPREAD_GAP = 1;             // 2페이지 사이 1px 틈 + 1px 책등 구분선(CSS) = 총 2px
const inkMeasuring = new Map();   // scoreId:p -> Promise<box|null>

function isValidInkBox(b) { return !!(b && b.x1 > b.x0 && b.y1 > b.y0 && b.x0 >= 0 && b.y0 >= 0 && b.x1 <= 1.0001 && b.y1 <= 1.0001); }
function inkBoxOf(score, p) {
  const ib = score && score.inkBoxes && score.inkBoxes[p];
  return isValidInkBox(ib) ? ib : null;
}
/* v12: 640px 한 장에서 '연결 요소(connected component)'로 잉크 경계와 음표 영역을 함께 구한다.
   · v9~v11의 240px 행/열 개수 임계 방식은 얇고 작은 글씨(악기 라벨 Vln./Vc./Pno., 페이지 번호, 푸터)와
     가장자리의 작은 음표를 임계에 못 미쳐 놓쳐, 그 경계로 자를 때 글자가 잘렸다(가운데 책등·바깥쪽에서 먹힘).
   · 640px 마스크에서 4px 미만의 점(JPEG 잡점·먼지)만 버리고 모든 덩어리를 살린 뒤,
     전체 잉크 상자(ink)와 '오선 띠(가로로 긴 줄)에 걸친 덩어리'의 상자(core)를 구한다.
     core 에는 악기 라벨처럼 오선 바로 옆의 작은 글씨도 들어가고, 멀리 떨어진 제목·푸터·페이지 번호는 빠진다. */
function detectInkCore(data, w, h) {
  // v15: 종이(배경)색 — 모서리 4패치(그림자에 오염될 수 있다) 대신, 페이지 전체를 3px 간격으로 표본해
  //      밝기 상위 15% 경계값(≈ 종이)을 찾고 그 밝기 무렵 픽셀들의 채널별 중앙값을 종이색으로 쓴다.
  //      가장자리에 깔린 회색 그림자·스캔 테두리·어두운 배경(15% 미만)이 배경 추정을 어둡게 바꿔
  //      종이 흰 픽셀까지 '잉크'로 세거나 진한 글씨를 놓치는 일을 막는다.
  const lumAt = (i) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  const samp = [];
  for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) samp.push({ i: (y * w + x) * 4, l: lumAt((y * w + x) * 4) });
  const sl = samp.map((o) => o.l).sort((a, b) => a - b);
  const bgLum = sl[Math.min(sl.length - 1, Math.floor(sl.length * 0.85))];
  const near = samp.filter((o) => Math.abs(o.l - bgLum) <= 10);
  const chMed = (ch) => { const v = near.map((o) => data[o.i + ch]).sort((a, b) => a - b); return v[v.length >> 1]; };
  let br = chMed(0), bg = chMed(1), bb = chMed(2);
  if (!near.length) { br = bg = bb = bgLum; }
  const lumThr = Math.max(46, bgLum * 0.22);
  const n = w * h;
  const lumA = new Float32Array(n);
  for (let i = 0, q = 0; i < n; i++, q += 4) lumA[i] = 0.299 * data[q] + 0.587 * data[q + 1] + 0.114 * data[q + 2];
  const hardLum = bgLum * 0.52;             // 이보다 진하면 무조건 잉크(음표·글자·굵은 획)
  const softLum = bgLum - lumThr * 0.55;    // 이보다 약간 어두운 픽셀은 주변과의 '대비'가 있을 때만 잉크(흐려진 가는 오선·글자 가장자리)
  const mask = new Uint8Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, q = i * 4;
      const L = lumA[i];
      if (L < hardLum) { mask[i] = 1; continue; }
      if (L < softLum) {
        // v15: 부드럽게 번지는 스캔 그림자·사진 그라데이션은 3x3 이웃과 밝기 차이가 거의 없어 잉크로 세지 않는다.
        //      반면 회색으로 흐려진 가는 오선·작은 글씨는 바로 옆 종이(밝음)와 대비가 커서 살아남는다.
        let mx = L;
        const ya = y > 0 ? y - 1 : 0, yb = y < h - 1 ? y + 1 : h - 1, xa = x > 0 ? x - 1 : 0, xb = x < w - 1 ? x + 1 : w - 1;
        for (let yy = ya; yy <= yb; yy++) for (let xx = xa; xx <= xb; xx++) { const v = lumA[yy * w + xx]; if (v > mx) mx = v; }
        if (mx - L >= 38) { mask[i] = 1; continue; }
      }
      const diff = Math.max(Math.abs(data[q] - br), Math.abs(data[q + 1] - bg), Math.abs(data[q + 2] - bb));
      if (diff > 90 && L < bgLum - 10) mask[i] = 1;   // 색이 다른 잉크(빨간 펜·형광펜 등)
    }
  }
  // v15: 가장자리 3% 띠 안에서 페이지 길이의 85% 이상을 꽉 채우는 가로·세로 직선(스캔 프레임·테두리선)은 잉크로 쓰지 않는다.
  //      테두리가 음표와 맞닿아 덩어리가 합쳐지면(그러면 성분 판별로는 못 거른다) 악보 경계가 페이지 전체로 망가지므로,
  //      덩어리를 묶기 전에 선 자체를 지운다. 오선은 페이지 폭의 100%를 채우며 가장자리 1% 안에 걸치지 않아 영향 없다.
  const edgeTol = Math.max(3, Math.round(Math.min(w, h) * 0.006));
  const band = Math.max(3, Math.round(Math.min(w, h) * 0.03));   // 바깥 3% 테두리 띠(스캔 테두리선·그림자 몫)
  const lineW = band;                                             // 그 띠의 각 줄을 검사한다
  for (let d = 0; d < lineW; d++) {
    for (const y of [d, h - 1 - d]) {
      let cnt = 0; const off = y * w; for (let x = 0; x < w; x++) if (mask[off + x]) cnt++;
      if (cnt >= w * 0.85) for (let x = 0; x < w; x++) mask[off + x] = 0;
    }
    for (const x of [d, w - 1 - d]) {
      if (x < 0 || x >= w) continue;
      let cnt = 0; for (let y = 0; y < h; y++) if (mask[y * w + x]) cnt++;
      if (cnt >= h * 0.85) for (let y = 0; y < h; y++) mask[y * w + x] = 0;
    }
  }
  // 8-이웃 연결 요소 — 스택 기반 flood fill (600k px 도 한 번에 수십 ms)
  const label = new Int32Array(n);   // 0 = 미방문
  const comps = [null];              // index 0 은 자리 채움
  const stack = new Int32Array(n);
  let cid = 0;
  for (let i = 0; i < n; i++) {
    if (!mask[i] || label[i]) continue;
    cid++;
    let sp = 0; stack[sp++] = i; label[i] = cid;
    let x0 = w, x1 = -1, y0 = h, y1 = -1, area = 0, inA = 0;
    while (sp > 0) {
      const p = stack[--sp], py = (p / w) | 0, px = p - py * w;
      area++;
      if (px >= band && px < w - band && py >= band && py < h - band) inA++;
      if (px < x0) x0 = px; if (px > x1) x1 = px;
      if (py < y0) y0 = py; if (py > y1) y1 = py;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = py + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const xx = px + dx; if (xx < 0 || xx >= w) continue;
          const q = yy * w + xx;
          if (mask[q] && !label[q]) { label[q] = cid; stack[sp++] = q; }
        }
      }
    }
    comps.push({ x0, x1, y0, y1, area, inA });
  }
  const MIN_AREA = 4;   // 1~3px 점은 잡점으로 버린다(작은 글씨 글리프는 8px 이상)
  // v15: 테두리선·스캔 프레임·가장자리 그림자 띠를 버린다.
  //   (A) 이미지 가장자리에 닿아 있고 88% 이상이 바깥 3% 띠 안에 있는 덩어리 → 테두리선·가장자리 그늘·그림자 띠
  //   (B) 가장자리에 붙어 페이지 절반 이상을 따라가는 얇은 선(두께 ≤ 띠의 0.75배)이면서 띠 밖으로 절반 넘게 못 나간 것 → 이중 테두리·그림자 경계
  //   (C) 가장자리에 닿지 않아도 페이지 전체(80% 이상)를 둘러싸는 얇은 사각 프레임 → 살짝 안쪽 스캔 테두리
  //   진짜 음표·오선·작은 글씨는 안쪽으로 넓게 걸쳐 있어(가장자리에 닿는 음표 덩어리도 띠 밖 비율이 커서) 살아남는다.
  let dropped = 0;
  for (let k = 1; k < comps.length; k++) {
    const c = comps[k]; if (c.area < MIN_AREA) continue;
    const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1;
    // 경계에 '붙었다'는 판정 여유: 테두리 띠의 65%(640px 폭에서 ~12px) 안에 들어오면 가장자리 성분으로 본다 — 바로 안쪽에 붙은 테두리선·그림자 경계도 포함
    const touchTol = Math.max(edgeTol, Math.round(band * 0.65));
    const touch = c.x0 <= touchTol || c.y0 <= touchTol || c.x1 >= w - 1 - touchTol || c.y1 >= h - 1 - touchTol;
    const thinLong = c.area / Math.max(cw, ch);
    const inFrac = c.inA / c.area;
    const spanX = cw / w, spanY = ch / h;
    const thinLimit = Math.max(3, band * 0.75);
    if ((touch && inFrac < 0.12)
      || (touch && inFrac < 0.45 && thinLong <= thinLimit && (spanX >= 0.55 || spanY >= 0.55))
      || (spanX >= 0.8 && spanY >= 0.8 && c.area / (cw * ch) <= 0.04 && thinLong <= thinLimit)) { c.drop = true; dropped++; }
  }
  if (dropped) for (let i = 0; i < n; i++) if (label[i] && comps[label[i]].drop) mask[i] = 0;
  let ix0 = w, ix1 = -1, iy0 = h, iy1 = -1, any = false;
  for (let k = 1; k < comps.length; k++) {
    const c = comps[k]; if (c.area < MIN_AREA || c.drop) continue; any = true;
    if (c.x0 < ix0) ix0 = c.x0; if (c.x1 > ix1) ix1 = c.x1;
    if (c.y0 < iy0) iy0 = c.y0; if (c.y1 > iy1) iy1 = c.y1;
  }
  if (!any || ix1 < ix0) return null;
  const hex = (v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  const padPx = 1;
  const ink = {
    x0: Math.max(0, (ix0 - padPx) / w), y0: Math.max(0, (iy0 - padPx) / h),
    x1: Math.min(1, (ix1 + 1 + padPx) / w), y1: Math.min(1, (iy1 + 1 + padPx) / h),
    bg: '#' + hex(br) + hex(bg) + hex(bb),
  };
  // 음표 영역(core): 가로로 길게 이어지는 오선 띠(행 잉크 >= 38% 폭)를 찾고, 그 띠들에 걸친 덩어리만 모은다
  const rowC = new Uint16Array(h);
  for (let y = 0; y < h; y++) { let cnt = 0; const off = y * w; for (let x = 0; x < w; x++) if (mask[off + x]) cnt++; rowC[y] = cnt; }
  const gapM = Math.max(2, Math.round(h * 0.014));
  let bands = []; let s = -1, last = -1;
  for (let y = 0; y < h; y++) {
    if (rowC[y] >= w * 0.38) { if (s < 0) s = y; last = y; }
    else if (s >= 0 && y - last > gapM) { bands.push([s, last]); s = -1; last = -1; }
  }
  if (s >= 0) bands.push([s, last]);
  // v13: 페이지 1 구석의 'Score'·작곡가명 같은 짧은 글씨(넓어도 한두 줄짜리 띠)는 오선 띠가 아니므로 core에서 제외한다.
  //   진짜 오선 띠 = 여러 줄이 gapM 안에 모여 두께가 있고(minBandH) 가장 빽빽한 행이 페이지 폭의 절반 이상을 잉크로 채운다.
  const minBandH = Math.max(3, Math.round(h * 0.004));
  const staffBands = bands.filter((b) => {
    if ((b[1] - b[0] + 1) < minBandH) return false;
    let peak = 0; for (let y = b[0]; y <= b[1]; y++) if (rowC[y] > peak) peak = rowC[y];
    return peak >= w * 0.5;
  });
  if (staffBands.length) bands = staffBands;
  if (bands.length) {
    const yA = Math.max(0, bands[0][0] - gapM), yB = Math.min(h - 1, bands[bands.length - 1][1] + gapM);
    let cx0 = w, cx1 = -1, cy0 = h, cy1 = -1;
    for (let k = 1; k < comps.length; k++) {
      const c = comps[k]; if (c.area < MIN_AREA || c.drop) continue;
      if (c.y1 < yA || c.y0 > yB) continue;
      if (c.x0 < cx0) cx0 = c.x0; if (c.x1 > cx1) cx1 = c.x1;
      if (c.y0 < cy0) cy0 = c.y0; if (c.y1 > cy1) cy1 = c.y1;
    }
    if (cx1 >= cx0 && (cx1 - cx0) > w * 0.05 && (cy1 - cy0) > h * 0.05) {
      const core = {
        x0: Math.max(ink.x0, (cx0 - padPx) / w), x1: Math.min(ink.x1, (cx1 + 1 + padPx) / w),
        y0: Math.max(ink.y0, (cy0 - padPx) / h), y1: Math.min(ink.y1, (cy1 + 1 + padPx) / h),
      };
      if (core.x1 > core.x0 + 0.05 && core.y1 > core.y0 + 0.05) ink.core = core;
    }
  }
  return ink;
}
async function measureInkBox(score, p) {
  const have = inkBoxOf(score, p); if (have && have.v === INK_BOX_V) return have;
  const key = score.id + ':' + p;
  if (inkMeasuring.has(key)) return inkMeasuring.get(key);
  const pr = (async () => {
    try {
      const dims = getDims(score, p);
      const lw = INK_LOWRES_W, lh = Math.max(1, Math.round(lw * dims.h / dims.w));
      const c = document.createElement('canvas'); c.width = lw; c.height = lh;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (score.kind === 'pdf') {
        const src = await getPdfPage(score, p);
        const vp = src.page.getViewport({ scale: lw / src.vp.width });
        c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height));
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
        await src.page.render({ canvasContext: ctx, viewport: vp }).promise;
      } else {
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, lw, lh);
        const bmp = await getImageBitmap(score, p);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bmp, 0, 0, lw, lh);
      }
      const box = detectInkCore(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
      if (box) {
        box.v = INK_BOX_V;
        if (!Array.isArray(score.inkBoxes)) score.inkBoxes = [];
        score.inkBoxes[p] = box;
        saveScoreRecord(score, false);
      }
      return box;
    } catch (e) { console.warn('ink measure failed', e); return null; }
    finally { inkMeasuring.delete(key); }
  })();
  inkMeasuring.set(key, pr);
  return pr;
}

function cropPct(score) { const v = Number(score && score.crop); return isFinite(v) ? clamp(v, 0, 160) : 0; }
/* v12: '크기 조절' 0..200 — 0~160 여백 자르기(160=음표 영역), 160~200 은 그 위에 확대(160에서 1.0배 → 200에서 1.5배)
   v14: 0~160 은 페이지 가장자리→최종 음표 상자(targetBoxFor)를 한 번에 직선 보간한다 —
        모든 변(위·아래·좌·우·책등)이 (1 − c/160) 비율로 동시에 줄어 100%에서 속도가 꺾이지 않는다. */
const SIZE_MAX = 200, SIZE_CROP = 160, SIZE_ZOOM_SPAN = 80;
function zoomFromSize(sz) { const s = clamp(Number(sz) || 0, 0, SIZE_MAX); return s > SIZE_CROP ? 1 + (s - SIZE_CROP) / SIZE_ZOOM_SPAN : 1; }
function sizeFromCropZoom(crop, zoom) { const z = Number(zoom); return (z && z > 1.0001) ? Math.min(SIZE_MAX, SIZE_CROP + (z - 1) * SIZE_ZOOM_SPAN) : clamp(Number(crop) || 0, 0, SIZE_CROP); }
function docSizeOf(sc) { return sizeFromCropZoom(cropPct(sc), scoreZoom(sc)); }
function pageSizeOf(sc, p) {
  const ps = (sc && sc.pageSize) ? Number(sc.pageSize[p]) : NaN;
  if (isFinite(ps)) return clamp(ps, 0, SIZE_MAX);
  return docSizeOf(sc);
}
function pageCropPct(sc, p) { return Math.min(SIZE_CROP, pageSizeOf(sc, p)); }
/* 쪽별 확대 배율 — '현재 페이지' 모드에서 그 쪽에만 따로 준 160% 초과분만 반영(문서 전체 확대는 scoreZoom 담당) */
function pageZoomFor(sc, p) {
  const ps = (sc && sc.pageSize) ? Number(sc.pageSize[p]) : NaN;
  return (isFinite(ps) && ps > SIZE_CROP) ? zoomFromSize(ps) : 1;
}
function pageAutoOn(sc, p) {
  if (sc && sc.pageSize && sc.pageSize[p] != null) return !!(sc.pageAuto && sc.pageAuto[p]);
  return !!(sc && sc.cropAuto);
}
function trimYPct(score) { const v = Number(score && score.trimY); return isFinite(v) ? clamp(v, 0, 40) : 0; }
function trimXPct(score) { const v = Number(score && score.trimX); return isFinite(v) ? clamp(v, 0, 30) : 0; }
function coreBoxOf(ink) {
  const c = ink && ink.core;
  if (!c) return null;
  if (!(c.x1 > c.x0 + 0.05 && c.y1 > c.y0 + 0.05)) return null;
  if (c.x0 < ink.x0 - 0.002 || c.x1 > ink.x1 + 0.002 || c.y0 < ink.y0 - 0.002 || c.y1 > ink.y1 + 0.002) return null;
  return c;
}
/* 위·아래(trimY)·좌·우(trimX) 미세 트림: 지금 상자의 세로/가로 길이에 대해 쪽당 %만큼 안쪽으로 더 자른다 */
function edgeTrimBox(box, score) {
  const ty = trimYPct(score) / 100, tx = trimXPct(score) / 100;
  if (ty <= 0 && tx <= 0) return box;
  const dy = box.y1 - box.y0, dx = box.x1 - box.x0;
  return { x0: box.x0 + dx * tx, x1: box.x1 - dx * tx, y0: box.y0 + dy * ty, y1: box.y1 - dy * ty };
}
/* v14 피아스코어식 '대칭 여백 축소' 크롭 모델.
   최종 상자(targetBoxFor) = 160%에서 남는 영역(음표 영역 core + 안전 패드, core가 없으면 잉크 경계 + 패드).
   슬라이더 값 size(0..200)가 0→160%로 가는 동안 페이지 상자는
        box(c) = 페이지 전체 + (최종 상자 − 페이지 전체) × t,  t = c / 160
   로 직선 보간된다. 그래서 위·아래·좌·우 바깥 여백과 가운데 책등 여백이 모두 정확히 같은 비율
   (1 − t)로 남아 '어느 한쪽만 먼저 잘리거나 100%에서 속도가 꺾이는' 일이 없다.
   상자는 페이지 중심을 기준으로 줄어들고(각 변이 제 쪽으로 같은 비율), 표시 배치는 상자가 슬롯 가운데
   정렬되므로 오선지 중심은 화면의 같은 자리에 머문다. 160% 초과는 자르지 않고 확대 배율(pageZoomFor)로 키운다.
   안전 패드(수동 0.4%, 자동 0.8%)와 위·아래(trimY)·좌·우(trimX) 미세 트림은 그대로 적용된다. */
function targetBoxFor(score, p) {
  const ink = inkBoxOf(score, p);
  if (!ink) return null;
  const pad = pageAutoOn(score, p) ? 0.008 : 0.004;
  const tx0 = Math.max(0, ink.x0 - pad), ty0 = Math.max(0, ink.y0 - pad);
  const tx1 = Math.min(1, ink.x1 + pad), ty1 = Math.min(1, ink.y1 + pad);
  const core = coreBoxOf(ink);
  if (!core) return { x0: tx0, y0: ty0, x1: tx1, y1: ty1 };
  return {
    x0: Math.min(tx1, Math.max(tx0, core.x0 - pad)), y0: Math.min(ty1, Math.max(ty0, core.y0 - pad)),
    x1: Math.max(tx0, Math.min(tx1, core.x1 + pad)), y1: Math.max(ty0, Math.min(ty1, core.y1 + pad)),
  };
}
/* v15: 2쪽 펼침면의 두 쪽을 '거울 대칭'으로 묶는다 —
   왼쪽 쪽의 바깥 = 왼쪽 가장자리, 오른쪽 쪽의 바깥 = 오른쪽 가장자리, 책등 쪽은 두 쪽의 안쪽 여백끼리 짝.
   짝마다 더 작은(안전한) 여백을 함께 써서 어느 쪽 내용도 잘리지 않으면서
   두 쪽의 상자 폭·높이가 정확히 같아진다 → 배율 동일 · 위아래 오선 정렬 일치 · 책등 중심이 화면 중앙에 고정 ·
   슬라이더를 움직이면 양쪽 페이지의 여백이 같은 비율로 함께 줄고 함께 커진다.
   v14 와 달라진 점(2027-01-02 녹화 버그):
   · 사진 여러 장으로 가져온 악보(IMG_6753 외 3장)는 쪽마다 픽셀 크기·종횡비가 조금씩 다르다(스캔 앱이 장마다 자동 크롭).
     v14 는 크기 2%·종횡비 3% 넘게 다르면 짝을 포기해서, 왼쪽 쪽(여백 큼)만 크게 잘리고 오른쪽 쪽(빡빡한 스캔)은 거의 안 움직였다.
     상자는 페이지 대비 정규화 좌표라서 픽셀 크기가 달라도 그대로 짝지을 수 있다 → 크기·종횡비 차이는 짝짓기를 막지 않는다
     (모양이 아주 다른 쪽, 종횡비 12% 이상 차이만 짝짓지 않음).
   · 한 축이 '페이지 전체'(여백 합 1.5% 미만 = 상자 폭/높이 0.985 초과)로 나온 쪽은 잉크 검출이 실패한 것으로 보고
     그 축은 짝 상대의 여백을 쓴다 → 한 장의 잘못된 검출이 짝 전체의 자르기를 멈추지 않게 한다.
     (한쪽 가장자리에만 음표가 닿은 진짜 빡빡한 스캔은 자기 여백을 그대로 써서 음표를 자르지 않는다)
   반환: entries 순서대로 [왼쪽 상자, 오른쪽 상자] (묶을 수 없으면 null → 각자 계산) */
function pairTargetBoxes(ents) {
  if (!ents || ents.length !== 2) return null;
  const [a, b] = ents;
  if (!a || !b) return null;
  const TA = targetBoxFor(a.score, a.p), TB = targetBoxFor(b.score, b.p);
  if (!TA || !TB) return null;
  const da = getDims(a.score, a.p), dbm = getDims(b.score, b.p);
  if (!da || !dbm) return null;
  const arA = da.w / da.h, arB = dbm.w / dbm.h;
  if (Math.abs(arA - arB) / Math.max(arA, arB) > 0.12) return null;   // 모양이 아주 다른 쪽(가로 페이지 등)만 짝짓지 않는다
  const AX = (T) => ({ w: T.x1 - T.x0, h: T.y1 - T.y0 });
  const pa = AX(TA), pb = AX(TB);
  const DEG = 0.985;
  const degAw = pa.w > DEG, degBh = pb.h > DEG, degBw = pb.w > DEG, degAh = pa.h > DEG;
  let o, g, top, bot;                          // o=바깥 여백(좌우 공통), g=책등 여백(좌우 공통), top/bot=위·아래 여백
  if (degBw && !degAw) { o = TA.x0; g = 1 - TA.x1; }            // 오른쪽 쪽 가로 검출 실패 → 왼쪽 쪽 가로 여백을 거울처럼
  else if (degAw && !degBw) { o = 1 - TB.x1; g = TB.x0; }      // 왼쪽 쪽 가로 검출 실패 → 오른쪽 쪽 가로 여백을 거울처럼
  else { o = Math.min(TA.x0, 1 - TB.x1); g = Math.min(1 - TA.x1, TB.x0); }
  if (degBh && !degAh) { top = TA.y0; bot = 1 - TA.y1; }      // 오른쪽 쪽 세로 검출 실패 → 왼쪽 쪽 세로 여백
  else if (degAh && !degBh) { top = TB.y0; bot = 1 - TB.y1; } // 왼쪽 쪽 세로 검출 실패 → 오른쪽 쪽 세로 여백
  else { top = Math.min(TA.y0, TB.y0); bot = Math.min(1 - TA.y1, 1 - TB.y1); }
  o = Math.max(0, o); g = Math.max(0, g); top = Math.max(0, top); bot = Math.max(0, bot);
  if (!(o >= 0 && g >= 0 && o + g < 0.9 && top + bot < 0.9)) return null;
  if ((1 - o - g) > 0.995 && (1 - top - bot) > 0.995) return null;   // 양쪽 다 페이지 전체 → 짝지을 것이 없음(각자 계산)
  return [
    { x0: o, y0: top, x1: 1 - g, y1: 1 - bot },
    { x0: g, y0: top, x1: 1 - o, y1: 1 - bot },
  ];
}
/* 한 쪽의 '페이지 조정' 값이 서로 같을 때만(문서 전체 조절 중) 두 쪽을 거울 대칭으로 묶는다.
   '현재 페이지'로 한 쪽만 따로 맞춘 상태에서는 각자 계산해 그 쪽만 따로 커지게 둔다 */
function pairCropAligned(a, b) {
  if (!a || !b || a.score !== b.score) return false;
  return Math.abs(pageSizeOf(a.score, a.p) - pageSizeOf(b.score, b.p)) < 0.001
    && (pageAutoOn(a.score, a.p) === pageAutoOn(b.score, b.p));
}
function boxForTarget(T, size) {
  const c = clamp(Number(size) || 0, 0, SIZE_MAX);
  if (!(c > 0) || !T) return FULL_BOX;
  const t = Math.min(1, c / SIZE_CROP);
  return { x0: T.x0 * t, y0: T.y0 * t, x1: 1 + (T.x1 - 1) * t, y1: 1 + (T.y1 - 1) * t };
}
/* 페이지 하나의 크롭 상자(페이지 정규화 좌표). T 를 넘기면 그 목표 상자(거울 대칭 쪽 상자)를 쓴다 */
function cropBoxFor(score, p, T) {
  const tg = T || targetBoxFor(score, p);
  return edgeTrimBox(boxForTarget(tg, pageSizeOf(score, p)), score);
}
function pageNeedsInk(ent) {
  const sc = ent.score, sz = pageSizeOf(sc, ent.p), ink = inkBoxOf(sc, ent.p);
  if (!(sz > 0 || S.uiHidden)) return false;
  if (!ink) return true;
  return ink.v !== INK_BOX_V;
}
/* 지금 화면에 필요한 페이지들의 잉크 상자(와 v10 음표 영역)를 준비(없으면 측정)한다 */
async function ensureInkBoxesForStage() {
  const targets = [];
  if (S.layout === 'scroll') { for (const e of S.entries) targets.push(e); }
  else if (S.layout === 'half') { for (const i of [S.idx, S.idx + 1]) if (S.entries[i]) targets.push(S.entries[i]); }
  else { const idxs = spreadActive() ? [S.idx, S.idx + 1] : [S.idx]; for (const i of idxs) if (S.entries[i]) targets.push(S.entries[i]); }
  const todo = [];
  for (const e of targets) { if (pageNeedsInk(e)) todo.push(e); }
  for (let i = 0; i < todo.length; i += 4) {
    await Promise.all(todo.slice(i, i + 4).map((e) => measureInkBox(e.score, e.p)));
  }
}
function dropScoreCaches(scoreId) {
  if (pdfDocs.has(scoreId)) { pdfDocs.get(scoreId).then((d) => { try { d.destroy(); } catch (e) {} }).catch(() => {}); pdfDocs.delete(scoreId); }
  for (const k of Array.from(pdfPages.keys())) if (k.startsWith(scoreId + ':')) pdfPages.delete(k);
  for (const k of Array.from(imgBitmaps.keys())) if (k.startsWith(scoreId + ':')) { try { imgBitmaps.get(k).bmp.close(); } catch (e) {} imgBitmaps.delete(k); }
  for (const k of Array.from(annCache.keys())) if (k.startsWith(scoreId + ':')) annCache.delete(k);
  if (sharePngCache && sharePngCache.key && sharePngCache.key.startsWith(scoreId + ':')) sharePngCache = null;
}

/* ------------------------------ 상수 · 상태 ------------------------------ */
const COLORS = ['#2C2F2B', '#C0392B', '#1F6FB2', '#2F6F4E', '#D97706', '#7C3AED', '#DB2777', '#0EA5E9'];
const SIZES = [1.6, 2.1, 2.7, 3.4, 4.2, 5.2, 6.4, 8];
/* 음악 기호 스탬프 — 첼로·현악·관현악 실전 기호를 분류별로 */
const STAMP_GROUPS = [
  { label: '활', items: [['⊓', '다운보우 (아래 활)'], ['∨', '업보우 (위 활)']] },
  { label: '변화표', items: [['♯', '샤프'], ['♭', '플랫'], ['♮', '내추럴']] },
  { label: '표기', items: [['𝄐', '페르마타'], ['V.S.', 'V.S. — 바로 넘기기'], ['in 2', 'in 2'], ['in 3', 'in 3'], ['in 4', 'in 4'], ['in 6', 'in 6'], ['//', '시저라 // (숨·끊기)'], ['1st', '1st'], ['2nd', '2nd']] },
  { label: '셈여림', items: [['f', '포르테'], ['p', '피아노'], ['pp', '피아니시모'], ['ff', '포르티시모'], ['mf', '메조포르테'], ['cresc.', '크레센도'], ['dim.', '디미누엔도']] },
  { label: '주법', items: [['>', '악센트'], ['^', '마르카토'], ["'", '숨표 (브레스)']] },
  { label: '운지', items: [['0', '운지 0'], ['1', '운지 1'], ['2', '운지 2'], ['3', '운지 3'], ['4', '운지 4']] },
  { label: '악기', items: [['Fg', '바순 Fg'], ['Vc', '첼로 Vc'], ['Cb', '콘트라베이스 Cb'], ['Ob', '오보에 Ob'], ['Cl', '클라리넷 Cl'], ['Pf', '피아노 Pf'], ['Br', '브라스 Br'], ['Hr', '호른 Hr'], ['Tp', '트럼펫 Tp'], ['Tb', '트롬본 Tb'], ['Perc', '퍼커션 Perc'], ['Hp', '하프 Hp'], ['Timp', '팀파니 Timp']] },
];
const STAMPS = STAMP_GROUPS.reduce((a, g) => a.concat(g.items), []);
const TRAY_COLORS = ['#2C2F2B', '#C0392B', '#1F6FB2', '#2F6F4E', '#D97706', '#7C3AED'];
const SHAPES = [
  ['cresc', '크레센도 <', 'M3 12L21 4M3 12l18 8'],
  ['decresc', '데크레센도 >', 'M3 4l18 8M3 20l18-8'],
  ['slur', '슬러', 'M3 16Q12 4 21 16'],
  ['arrow', '화살표', 'M4 20L20 4M20 4h-8M20 4v8'],
  ['circle', '동그라미', 'M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10'],
  ['rect', '네모', 'M4 6h16v12H4z'],
];
const CATS = ['첼로', '플루트', '피아노', '기타'];

const S = {
  scores: [], setlists: [],
  tabs: [], tabIdx: -1,
  entries: [], idx: 0,
  layout: localStorage.getItem('ts_layout') || 'single',   // single | scroll | half
  anim: localStorage.getItem('ts_anim') || 'stack',       // stack | scroll
  double: localStorage.getItem('ts_double') === '1',
  pageZoom: {}, zoomLock: localStorage.getItem('ts_zoomlock') !== '0',
  adjMode: 'doc', adjSel: 0,   // v13: 페이지 조정은 항상 '전체(문서 전체)'에서 시작한다
  inkMode: false, tool: 'pen', penOnly: localStorage.getItem('ts_penonly') !== '0',
  color: '#C0392B', size: 3.4, alpha: 1, stampGlyph: '∨', shape: 'arrow',
  uiHidden: false, gesture: localStorage.getItem('ts_gesture') !== '0',
  awake: localStorage.getItem('ts_awake') !== '0',
  theme: localStorage.getItem('ts_theme') || 'cream',
  turnDir: 0,
  lib: {
    q: '', tag: '', sort: localStorage.getItem('ts_sort') || 'recent', view: localStorage.getItem('ts_view') || 'grid',
    selecting: false, sel: new Set(), tagBar: false, searchOpen: false,
    listSort: 'name', listEdit: false, listQ: '',
  },
  drawerOpen: false, drawerTab: 'all',
};
window.TS = { S };

/* ------------------------------ 테마 ------------------------------ */
function applyTheme() {
  document.body.className = 'theme-' + S.theme;
  const meta = $('meta[name=theme-color]');
  const colors = { cream: '#FAF7F0', white: '#F4F5F7', sepia: '#F1E8D2', dark: '#141712' };
  if (meta) meta.setAttribute('content', colors[S.theme] || '#FAF7F0');
  $$('#themeRow .chip').forEach((c) => c.classList.toggle('on', c.dataset.theme === S.theme));
}

/* ==========================================================================
   책 표지 (SVG 자동 생성)
   ========================================================================== */
const COVER_STYLES = ['crimson', 'sky', 'cream', 'forest', 'navy', 'sepia'];
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0; return h; }
function autoCoverStyle(score) { return COVER_STYLES[hashStr((score.title || '') + (score.id || '')) % COVER_STYLES.length]; }
function wrapTitle(t, max = 10, maxLines = 3) {
  const words = String(t).replace(/\s+/g, ' ').trim().split(' ');
  const lines = []; let cur = '';
  for (const w of words) {
    if (!cur) { cur = w; continue; }
    if ((cur + ' ' + w).length <= max) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  const out = [];
  for (let l of lines) {
    while (l.length > max + 2) { out.push(l.slice(0, max)); l = l.slice(max); }
    out.push(l);
  }
  if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] = out[maxLines - 1].slice(0, max - 1) + '…'; }
  return out.length ? out : [''];
}
function coverTextLines(lines, x, y, size, fill, o = {}) {
  const { weight = 700, family = "Georgia,'Nanum Myeongjo','Noto Serif KR','Apple SD Gothic Neo',serif", anchor = 'middle', lh = 1.28, opacity = 1 } = o;
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${fill}" opacity="${opacity}">` +
    lines.map((l, i) => `<tspan x="${x}" dy="${i ? Math.round(size * lh) : 0}">${svgEsc(l)}</tspan>`).join('') + `</text>`;
}
function coverSVG(score) {
  const style = score.coverStyle && COVER_STYLES.includes(score.coverStyle) ? score.coverStyle : autoCoverStyle(score);
  const title = score.title || '악보';
  const sub = score.artist || score.composer || '';
  let body = '';
  if (style === 'crimson') {
    // 클래식 빨간 양장 + 왼쪽 피아노 건반 책등
    let keys = '';
    for (let y = 0; y <= 400; y += 14) keys += `<line x1="0" y1="${y}" x2="46" y2="${y}"/>`;
    let blacks = '';
    for (let g = 0, y = 7; y < 400; g++, y += 14) {
      const oct = g % 7;
      if ([0, 1, 3, 4, 5].includes(oct)) blacks += `<rect x="18" y="${y}" width="28" height="8" rx="1"/>`;
    }
    const lines = wrapTitle(title, 9, 3);
    body = `<defs><linearGradient id="cg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A53333"/><stop offset="1" stop-color="#7C1D1D"/></linearGradient></defs>
      <rect width="300" height="400" fill="url(#cg1)"/>
      <rect x="0" y="0" width="46" height="400" fill="#F4EDDC"/>
      <g stroke="#A79C86" stroke-width="1">${keys}</g>
      <g fill="#231F1B">${blacks}</g>
      <rect x="46" y="0" width="3" height="400" fill="#5E1414" opacity=".65"/>
      <rect x="62" y="22" width="216" height="356" fill="none" stroke="#DCB55C" stroke-width="1.4" opacity=".75"/>
      <rect x="68" y="28" width="204" height="344" fill="none" stroke="#DCB55C" stroke-width=".7" opacity=".55"/>
      ${coverTextLines(lines, 170, 190 - (lines.length - 1) * 11, 26, '#FFF7E8', { weight: 700 })}
      <line x1="128" y1="${212 + (lines.length - 1) * 16}" x2="212" y2="${212 + (lines.length - 1) * 16}" stroke="#DCB55C" stroke-width="1.2" opacity=".8"/>`;
  } else if (style === 'sky') {
    const lines = wrapTitle(title, 9, 3);
    body = `<defs><linearGradient id="cg2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9AD4EF"/><stop offset="1" stop-color="#57A6CF"/></linearGradient></defs>
      <rect width="300" height="400" fill="url(#cg2)"/>
      <g fill="none" stroke="#FFFFFF" stroke-width="15" stroke-linecap="round" opacity=".42">
        <path d="M196 330 C150 340 140 290 196 268 C256 244 262 170 200 142 C138 114 72 150 60 214 C48 280 108 330 170 304"/>
        <path d="M170 304 C206 288 214 246 190 226 C166 206 128 220 126 250"/>
        <path d="M196 142 C204 90 232 58 252 34"/>
      </g>
      ${coverTextLines(lines, 22, 58, 25, '#153A5E', { anchor: 'start', weight: 700 })}
      ${sub ? `<text x="22" y="${76 + lines.length * 30}" font-family="Georgia,serif" font-size="13" fill="#1D4E78" opacity=".85">${svgEsc(sub.slice(0, 20))}</text>` : ''}`;
  } else if (style === 'cream') {
    const lines = wrapTitle(title, 10, 3);
    body = `<defs><linearGradient id="cg3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3E6AE"/><stop offset="1" stop-color="#E0CB82"/></linearGradient></defs>
      <rect width="300" height="400" fill="url(#cg3)"/>
      <rect x="18" y="14" width="264" height="372" fill="none" stroke="#B9A257" stroke-width="1" opacity=".55"/>
      ${coverTextLines(lines, 150, 170 - (lines.length - 1) * 12, 27, '#4B3A12', { weight: 700 })}
      <line x1="60" y1="322" x2="240" y2="322" stroke="#8C7A3D" stroke-width="1.6"/>
      <line x1="60" y1="328" x2="240" y2="328" stroke="#8C7A3D" stroke-width=".8"/>
      <line x1="60" y1="326" x2="60" y2="352" stroke="#8C7A3D" stroke-width="1"/>`;
  } else if (style === 'forest') {
    const lines = wrapTitle(title, 9, 3);
    body = `<defs><linearGradient id="cg4" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2A5C44"/><stop offset="1" stop-color="#173A2A"/></linearGradient></defs>
      <rect width="300" height="400" fill="url(#cg4)"/>
      <rect x="20" y="20" width="260" height="360" fill="none" stroke="#D2B26A" stroke-width="1.5" opacity=".85"/>
      <rect x="27" y="27" width="246" height="346" fill="none" stroke="#D2B26A" stroke-width=".7" opacity=".6"/>
      <path d="M150 52 l10 12 -10 12 -10 -12z" fill="none" stroke="#D2B26A" stroke-width="1.4"/>
      ${coverTextLines(lines, 150, 190 - (lines.length - 1) * 12, 27, '#F6EEDB', { weight: 700 })}
      <line x1="120" y1="${218 + (lines.length - 1) * 18}" x2="180" y2="${218 + (lines.length - 1) * 18}" stroke="#D2B26A" stroke-width="1.2" opacity=".8"/>
      ${sub ? `<text x="150" y="318" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="14" fill="#D9C48F" opacity=".9">${svgEsc(sub.slice(0, 22))}</text>` : ''}`;
  } else if (style === 'navy') {
    const lines = wrapTitle(title, 9, 3);
    let staff = '';
    for (let i = 0; i < 5; i++) staff += `<line x1="0" y1="${300 + i * 9}" x2="300" y2="${300 + i * 9}" stroke="#8FA6D6" stroke-width=".8" opacity=".35"/>`;
    body = `<defs><linearGradient id="cg5" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22365C"/><stop offset="1" stop-color="#121D33"/></linearGradient></defs>
      <rect width="300" height="400" fill="url(#cg5)"/>
      ${staff}
      <g fill="#D9B45A" opacity=".9"><circle cx="60" cy="70" r="1.6"/><circle cx="96" cy="48" r="1.1"/><circle cx="232" cy="80" r="1.4"/><circle cx="252" cy="52" r="1"/></g>
      ${coverTextLines(lines, 150, 168 - (lines.length - 1) * 12, 27, '#E9C97A', { weight: 700 })}
      <line x1="90" y1="${200 + (lines.length - 1) * 18}" x2="210" y2="${200 + (lines.length - 1) * 18}" stroke="#D9B45A" stroke-width="1.1" opacity=".85"/>`;
  } else {
    // sepia — 18세기 초상화 메달리온
    const lines = wrapTitle(title, 11, 2);
    const nm = (score.composer || score.artist || 'Classic').slice(0, 18);
    body = `<defs><linearGradient id="cg6" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D0AE97"/><stop offset="1" stop-color="#B8917A"/></linearGradient></defs>
      <rect width="300" height="400" fill="url(#cg6)"/>
      <rect x="0" y="0" width="300" height="46" fill="#7C5F4E" opacity=".55"/>
      <g stroke="#E7D2BF" stroke-width="1" opacity=".5"><line x1="0" y1="14" x2="300" y2="14"/><line x1="0" y1="24" x2="300" y2="24"/><line x1="0" y1="34" x2="300" y2="34"/></g>
      <rect x="0" y="352" width="300" height="48" fill="#7C5F4E" opacity=".4"/>
      <text x="28" y="180" font-family="Georgia,serif" font-style="italic" font-size="15" fill="#4A3323">${svgEsc(nm)}</text>
      <line x1="28" y1="192" x2="118" y2="192" stroke="#4A3323" stroke-width=".9" opacity=".7"/>
      <ellipse cx="205" cy="214" rx="62" ry="76" fill="#E9D7C4" stroke="#7A5A45" stroke-width="2"/>
      <clipPath id="cgclip"><ellipse cx="205" cy="214" rx="60" ry="74"/></clipPath>
      <g clip-path="url(#cgclip)">
        <ellipse cx="205" cy="252" rx="44" ry="58" fill="#5C4133"/>
        <circle cx="205" cy="192" r="30" fill="#D9B79B"/>
        <path d="M174 184 C172 150 196 138 210 140 C232 140 244 160 238 188 C230 166 214 156 198 160 C184 164 178 174 174 184z" fill="#EFE6D6"/>
      </g>
      ${coverTextLines(lines, 150, 342, 19, '#FFF4E4', { weight: 700 })}`;
  }
  return `<svg viewBox="0 0 300 400" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${svgEsc(title)} 표지">${body}</svg>`;
}
function coverHTML(score) {
  if (score.coverImg) return `<div class="cover"><img src="${score.coverImg}" alt=""></div>`;
  if (score.coverMode === 'thumb' && score.thumb) return `<div class="cover"><img src="${score.thumb}" alt=""></div>`;
  return `<div class="cover">${coverSVG(score)}</div>`;
}

/* ==========================================================================
   데이터 로드 · 가져오기 · 내보내기
   ========================================================================== */
async function loadScores() {
  S.scores = (await dbAll('scores')).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  S.setlists = (await dbAll('setlists')).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  // v8에서 '모든 페이지 확대'(fitZoom)로 저장해 둔 악보는 v9 첫 실행 때 한 번만 여백 자동 맞추기로 이어받는다
  const migrated = await dbGet('meta', 'v9cropmig').catch(() => null);
  if (!migrated) {
    for (const sc of S.scores) {
      if (sc.crop == null && typeof sc.fitZoom === 'number' && sc.fitZoom > 1) {
        sc.crop = 100; sc.cropAuto = true; sc.fitZoom = 1;
        dbPut('scores', sc).catch(() => {});
      }
    }
    dbPut('meta', { k: 'v9cropmig', v: true }).catch(() => {});
  }
}

async function makeThumbFromCanvas(canvas) {
  const c = document.createElement('canvas'); const tw = 300; const th = Math.round(tw * canvas.height / canvas.width);
  c.width = tw; c.height = th; const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, tw, th);
  ctx.drawImage(canvas, 0, 0, tw, th);
  return c.toDataURL('image/jpeg', 0.72);
}
function defaultCategory() { return S.lib.tag && CATS.includes(S.lib.tag) ? S.lib.tag : '기타'; }

async function importPdf(file, opts = {}) {
  const title = (opts.title || '').trim() || stripExt(file.name);
  toast(`「${title}」 읽는 중…`, 6000);
  const buf = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  const n = doc.numPages; const dims = [];
  for (let i = 0; i < n; i++) { const pg = await doc.getPage(i + 1); const vp = pg.getViewport({ scale: 1 }); dims.push({ w: vp.width, h: vp.height }); }
  let thumb = opts.thumb;
  if (!thumb) {
    const pg1 = await doc.getPage(1); const vp1 = pg1.getViewport({ scale: 1 }); const scale = 320 / vp1.width;
    const vpt = pg1.getViewport({ scale });
    const tc = document.createElement('canvas'); tc.width = Math.round(vpt.width); tc.height = Math.round(vpt.height);
    const tctx = tc.getContext('2d'); tctx.fillStyle = '#fff'; tctx.fillRect(0, 0, tc.width, tc.height);
    await pg1.render({ canvasContext: tctx, viewport: vpt }).promise;
    thumb = await makeThumbFromCanvas(tc);
  }
  await doc.destroy();
  const score = {
    id: uid(), title, category: opts.category || defaultCategory(), kind: 'pdf', pageCount: n, pageDims: dims,
    thumb, bookmarks: [], tags: [], fileName: file.name, sizeBytes: file.size, createdAt: Date.now(), updatedAt: Date.now(), lastOpenedAt: Date.now(),
  };
  if (opts.composer) score.composer = opts.composer;
  await dbPut('scores', score);
  await dbPut('files', { key: score.id + ':0', scoreId: score.id, idx: 0, blob: file });
  return score;
}
async function importImages(files, forcedTitle, opts = {}) {
  files = files.slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  toast(`이미지 ${files.length}장 가져오는 중…`, 4000);
  const dims = []; let firstCanvas = null; let total = 0;
  for (const f of files) {
    total += f.size || 0;
    const bmp = await loadImageBlob(f); dims.push({ w: bmp.width, h: bmp.height });
    if (!firstCanvas) {
      const tw = 320, th = Math.round(tw * bmp.height / bmp.width);
      firstCanvas = document.createElement('canvas'); firstCanvas.width = tw; firstCanvas.height = th;
      firstCanvas.getContext('2d').drawImage(bmp, 0, 0, tw, th);
    }
    try { bmp.close(); } catch (e) {}
  }
  const thumb = opts.thumb || await makeThumbFromCanvas(firstCanvas);
  const title = (forcedTitle || '').trim() || (files.length > 1 ? `${stripExt(files[0].name)} 외 ${files.length - 1}장` : stripExt(files[0].name));
  const score = { id: uid(), title, category: opts.category || defaultCategory(), kind: 'image', pageCount: files.length, pageDims: dims, thumb, bookmarks: [], tags: [], sizeBytes: total, createdAt: Date.now(), updatedAt: Date.now(), lastOpenedAt: Date.now() };
  if (opts.composer) score.composer = opts.composer;
  await dbPut('scores', score);
  for (let i = 0; i < files.length; i++) await dbPut('files', { key: score.id + ':' + i, scoreId: score.id, idx: i, blob: files[i] });
  return score;
}

/* ---- 가져오기 준비 → 저장 모달(제목·분류·작곡가) → 저장 ---- */
let savePlan = null;   // { source: 'file' | 'camera', category, items: [...] }
let saveBusy = false;
function saveCameraTitle(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `스캔 ${d.getMonth() + 1}월 ${d.getDate()}일 ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function saveSubLabel(it) {
  if (it.kind === 'pdf') return it.file.name;
  return it.files.length > 1 ? `${it.files[0].name} 외 ${it.files.length - 1}장` : it.files[0].name;
}
async function preparePdfEntry(file) {
  const def = stripExt(file.name);
  const it = { kind: 'pdf', file, defaultTitle: def, title: def, thumb: '', pageCount: 0, meta: 'PDF' };
  let doc = null;
  try {
    const buf = await file.arrayBuffer();
    doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
    it.pageCount = doc.numPages;
    it.meta = `PDF · ${it.pageCount}쪽`;
    if (doc.numPages > 0) {
      const pg = await doc.getPage(1); const vp1 = pg.getViewport({ scale: 1 });
      const vpt = pg.getViewport({ scale: 320 / vp1.width });
      const tc = document.createElement('canvas'); tc.width = Math.round(vpt.width); tc.height = Math.round(vpt.height);
      const tctx = tc.getContext('2d'); tctx.fillStyle = '#fff'; tctx.fillRect(0, 0, tc.width, tc.height);
      await pg.render({ canvasContext: tctx, viewport: vpt }).promise;
      it.thumb = await makeThumbFromCanvas(tc);
    }
  } catch (e) { console.error(e); return null; }
  finally { if (doc) { try { await doc.destroy(); } catch (e) {} } }
  return it;
}
async function prepareImageEntry(files, defTitle, meta) {
  files = files.slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const it = { kind: 'image', files, defaultTitle: defTitle, title: defTitle, thumb: '', pageCount: files.length };
  it.meta = meta || (files.length > 1 ? `이미지 ${files.length}장 묶음` : '이미지 1장');
  try {
    const bmp = await loadImageBlob(files[0]);
    try {
      const tw = 320, th = Math.round(tw * bmp.height / bmp.width);
      const c = document.createElement('canvas'); c.width = tw; c.height = th;
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, tw, th); ctx.drawImage(bmp, 0, 0, tw, th);
      it.thumb = await makeThumbFromCanvas(c);
    } finally { try { bmp.close(); } catch (e) {} }
  } catch (e) { console.error(e); return null; }
  return it;
}
async function prepareImportFiles(fileList) {
  const files = Array.from(fileList || []); if (!files.length) return;
  const pdfs = files.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
  const imgs = files.filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|bmp|gif)$/i.test(f.name));
  if (!pdfs.length && !imgs.length) { toast('PDF 또는 이미지 파일을 골라 주세요', 2600); return; }
  toast('악보 준비 중…', 4000);
  const items = [];
  for (const f of pdfs) {
    const it = await preparePdfEntry(f);
    if (it) items.push(it); else toast(`「${stripExt(f.name)}」 PDF를 읽지 못했어요`, 3200);
  }
  if (imgs.length) {
    const def = imgs.length > 1 ? `${stripExt(imgs[0].name)} 외 ${imgs.length - 1}장` : stripExt(imgs[0].name);
    const it = await prepareImageEntry(imgs, def);
    if (it) items.push(it); else toast('이미지를 읽지 못했어요', 3200);
  }
  if (!items.length) return;
  openSaveModal('file', items);
}
async function prepareCameraFiles(fileList) {
  const files = Array.from(fileList || []); if (!files.length) return;
  toast('사진 준비 중…', 4000);
  const it = await prepareImageEntry(files, saveCameraTitle(), files.length > 1 ? `카메라 캡처 · 이미지 ${files.length}장` : '카메라 캡처 · 이미지 1장');
  if (!it) { toast('카메라 사진을 불러오지 못했어요', 3200); return; }
  openSaveModal('camera', [it]);
}
function openSaveModal(source, items) {
  savePlan = { source, items, category: defaultCategory() };
  saveBusy = false;
  clearTimeout(toastTimer); $id('toast').classList.remove('show');
  renderSaveModal();
  openModal('modalSaveScore');
  setTimeout(() => { const first = $('#saveFields .save-title'); if (first) { try { first.focus(); first.select(); } catch (e) {} } }, 70);
}
function renderSaveModal() {
  const plan = savePlan; if (!plan) return;
  const items = plan.items; const multi = items.length > 1; const first = items[0];
  $id('saveThumb').innerHTML = first.thumb ? `<img src="${first.thumb}" alt="">` : '<svg class="ic"><use href="#i-cloud"/></svg>';
  $id('saveHeadTitle').textContent = plan.source === 'camera' ? '카메라 악보 저장' : '악보 저장';
  if (!multi) {
    $id('saveMetaMain').textContent = first.meta;
    $id('saveMetaSub').textContent = saveSubLabel(first);
  } else {
    const np = items.filter((x) => x.kind === 'pdf').length;
    const ni = items.filter((x) => x.kind === 'image').reduce((a, x) => a + x.pageCount, 0);
    $id('saveMetaMain').textContent = `악보 ${items.length}개를 한 번에 저장`;
    $id('saveMetaSub').textContent = [np ? `PDF ${np}개` : '', ni ? `이미지 ${ni}장 묶음` : ''].filter(Boolean).join(' · ');
  }
  $id('saveFields').innerHTML = items.map((it, i) => {
    const inp = `<input id="saveTitle${i}" class="save-title" data-i="${i}" type="text" autocomplete="off" placeholder="악보 제목" value="${esc(it.title)}">`;
    if (!multi) return `<div class="save-field"><label class="lbl" for="saveTitle0">제목</label>${inp}</div>`;
    return `<div class="save-field save-multi"><div class="save-row"><div class="save-row-thumb">${it.thumb ? `<img src="${it.thumb}" alt="">` : ''}</div><div class="save-row-info"><div class="save-row-sub">${esc(saveSubLabel(it))}</div><div class="save-row-meta">${esc(it.meta)}</div></div></div><label class="lbl" for="saveTitle${i}">제목</label>${inp}</div>`;
  }).join('');
  $id('saveCats').innerHTML = CATS.map((c) => `<button type="button" class="chip${c === plan.category ? ' on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
  $id('saveComposer').value = '';
  const ok = $id('saveOk'); ok.disabled = false; ok.textContent = multi ? '모두 저장' : '저장';
}
async function doSaveScore() {
  const plan = savePlan; if (!plan || saveBusy) return;
  const inputs = $$('#saveFields .save-title');
  const titles = inputs.map((inp) => inp.value.trim());
  for (let i = 0; i < titles.length; i++) {
    if (!titles[i]) { toast('제목을 입력해 주세요', 1800); try { inputs[i].focus(); } catch (e) {} return; }
  }
  const category = plan.category || defaultCategory();
  const composer = $id('saveComposer').value.trim();
  saveBusy = true;
  const okBtn = $id('saveOk'); okBtn.disabled = true; okBtn.textContent = '저장 중…';
  const added = []; let failed = 0;
  for (let i = 0; i < plan.items.length; i++) {
    const it = plan.items[i]; const opts = { title: titles[i], category, composer, thumb: it.thumb };
    try {
      if (it.kind === 'pdf') added.push(await importPdf(it.file, opts));
      else added.push(await importImages(it.files, titles[i], opts));
    } catch (e) { failed++; console.error(e); }
  }
  saveBusy = false;
  savePlan = null;
  closeModal();
  if (failed) toast(`저장하지 못한 항목이 ${failed}개 있어요: ${(added.length ? '나머지는 저장됨' : '다시 시도해 주세요')}`, 3600);
  if (!added.length) return;
  await loadScores(); renderLibrary();
  toast(added.length > 1 ? `${added.length}권의 악보를 저장했어요 ✨` : '악보를 저장했어요 ✨');
  await openScore(added[added.length - 1], 0);
}

/* ==========================================================================
   v18: 공유 받기 — Web Share Target 인박스(trinity_share_inbox_v1) · file_handlers(launchQueue) · 드래그 앤 드롭
   ========================================================================== */
const SHARE_INBOX_DB = 'trinity_share_inbox_v1';
const SHARE_INBOX_STORE = 'pending';
function shareInboxOpen() {
  return new Promise((res, rej) => {
    let rq;
    try { rq = indexedDB.open(SHARE_INBOX_DB, 1); } catch (e) { rej(e); return; }
    rq.onupgradeneeded = () => {
      const d = rq.result;
      if (!d.objectStoreNames.contains(SHARE_INBOX_STORE)) d.createObjectStore(SHARE_INBOX_STORE, { keyPath: 'id', autoIncrement: true });
    };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
}
async function shareInboxTakeAll() {
  let inbox;
  try { inbox = await shareInboxOpen(); } catch (e) { return []; }
  try {
    const items = await new Promise((res, rej) => {
      const tx = inbox.transaction(SHARE_INBOX_STORE, 'readonly');
      const rq = tx.objectStore(SHARE_INBOX_STORE).getAll();
      rq.onsuccess = () => res(rq.result || []); rq.onerror = () => rej(rq.error);
    });
    return items.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0) || (a.id || 0) - (b.id || 0));
  } catch (e) { console.warn('share inbox read failed', e); return []; }
  finally { try { inbox.close(); } catch (e) {} }
}
async function shareInboxDelete(ids) {
  if (!ids || !ids.length) return;
  let inbox;
  try { inbox = await shareInboxOpen(); } catch (e) { return; }
  try {
    await new Promise((res, rej) => {
      const tx = inbox.transaction(SHARE_INBOX_STORE, 'readwrite');
      const st = tx.objectStore(SHARE_INBOX_STORE);
      ids.forEach((id) => { try { st.delete(id); } catch (e) {} });
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
    });
  } catch (e) { console.warn('share inbox clear failed', e); }
  finally { try { inbox.close(); } catch (e) {} }
}
/* 공유·파일 핸들러로 받은 파일을 기존 importPdf / importImages 파이프라인 그대로 악보에 추가한다.
   (제목·분류는 기본값 — 서랍의 + 가져오기 처럼 저장 모달로 막지 않고 바로 추가하고 방금 받은 악보를 연다) */
async function autoImportSharedFiles(fileList) {
  const files = Array.from(fileList || []).filter((f) => f && (f.size == null || f.size > 0));
  const pdfs = files.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''));
  const imgs = files.filter((f) => /^image\//.test(f.type || '') || /\.(jpe?g|png|webp|bmp|gif|heic|heif)$/i.test(f.name || ''));
  const added = []; let failed = 0;
  const cat = defaultCategory();
  for (const f of pdfs) {
    try { added.push(await importPdf(f, { category: cat })); } catch (e) { failed++; console.error('shared pdf import failed', e); }
  }
  if (imgs.length) {
    const first = stripExt(imgs[0].name || '공유한 악보');
    const title = imgs.length > 1 ? `${first} 외 ${imgs.length - 1}장` : first;
    try { added.push(await importImages(imgs, title, { category: cat })); } catch (e) { failed++; console.error('shared image import failed', e); }
  }
  const unknown = files.length - pdfs.length - imgs.length;
  if (added.length) {
    await loadScores(); renderLibrary();
    toast(added.length > 1 ? `공유받은 악보 ${added.length}개를 추가했어요` : '공유받은 악보를 추가했어요', 2800);
    await openScore(added[added.length - 1], 0);
  } else if (failed || unknown) {
    toast('공유받은 파일을 악보로 읽지 못했어요', 3200);
  }
  return { added, failed, unknown };
}
/* ?shared=1 로 들어오면 인박스의 공유 파일을 모두 꺼내 악보로 가져오고 주소에서 ?shared=1 을 지운다 */
async function processSharedInbox() {
  let shared = false;
  try { shared = new URLSearchParams(location.search).get('shared') === '1'; } catch (e) {}
  if (!shared) return null;
  // 먼저 주소를 정리한다 — 새로고침해도 같은 공유를 다시 처리하지 않는다
  try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
  const recs = await shareInboxTakeAll();
  const files = []; const ids = [];
  for (const rec of recs) {
    if (!rec) continue;
    if (rec.id != null) ids.push(rec.id);
    const blob = rec.blob;
    if (!blob || !blob.size) continue;
    const name = rec.name || '공유한 악보';
    try {
      files.push(new File([blob], name, { type: rec.type || blob.type || '', lastModified: rec.lastModified || rec.addedAt || Date.now() }));
    } catch (e) { files.push(Object.assign(blob, { name })); }
  }
  if (!files.length) { await shareInboxDelete(ids); return { added: [], failed: 0, unknown: 0, empty: true }; }
  let res;
  try { res = await autoImportSharedFiles(files); } finally { await shareInboxDelete(ids); }
  return res;
}
/* 이미 앱이 열려 있을 때 파일 핸들러(file_handlers)로 실행되면 launchQueue 로 파일이 들어온다 */
function wireLaunchQueue() {
  if (!window.launchQueue || typeof window.launchQueue.setConsumer !== 'function') return;
  try {
    window.launchQueue.setConsumer(async (launchParams) => {
      try {
        const handles = Array.from((launchParams && launchParams.files) || []);
        if (!handles.length) return;
        const files = [];
        for (const h of handles) {
          try {
            const f = (h && typeof h.getFile === 'function') ? await h.getFile() : h;
            if (!f || !(f.size > 0)) continue;
            files.push(new File([f], f.name || (h && h.name) || '공유한 악보', { type: f.type || '', lastModified: f.lastModified || Date.now() }));
          } catch (e) { console.warn('launch file read failed', e); }
        }
        if (files.length) await autoImportSharedFiles(files);
      } catch (e) { console.warn('launchQueue consumer failed', e); }
    });
  } catch (e) { console.warn('launchQueue setup failed', e); }
}
/* 데스크톱 · iPad Split View 에서 PDF·이미지를 창에 끌어다 놓아도 기존 + 가져오기 파이프라인으로 받는다 */
function wireDropImport() {
  const hasFiles = (e) => {
    const dt = e.dataTransfer; if (!dt) return false;
    try { return Array.from(dt.types || []).indexOf('Files') >= 0; } catch (err) { return false; }
  };
  let depth = 0;
  window.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; });
  window.addEventListener('dragover', (e) => { if (!hasFiles(e)) return; e.preventDefault(); try { e.dataTransfer.dropEffect = 'copy'; } catch (err) {} });
  window.addEventListener('dragleave', (e) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); });
  window.addEventListener('drop', async (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); depth = 0;
    const fl = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
    if (!fl.length) return;
    await prepareImportFiles(fl);
  });
}

/* ---- 데모 시드 ---- */
async function seedDemo() {
  try {
    const seeded = await dbGet('meta', 'seeded'); if (seeded) return;
    const existing = await dbAll('scores');
    if (existing.length === 0) {
      const dims = { w: 1240, h: 1754 };
      const blobs = [];
      for (let i = 0; i < 3; i++) {
        const r = await fetch(`demo/page${i + 1}.png`); if (!r.ok) throw new Error('demo fetch ' + r.status);
        blobs.push(await r.blob());
      }
      const bmp = await loadImageBlob(blobs[0]); const tw = 320; const th = Math.round(tw * bmp.height / bmp.width);
      const c = document.createElement('canvas'); c.width = tw; c.height = th; c.getContext('2d').drawImage(bmp, 0, 0, tw, th);
      const thumb = await makeThumbFromCanvas(c); try { bmp.close(); } catch (e) {}
      const now = Date.now();
      const DEMOS = [
        { id: 'demo-ode', title: '환희의 송가 (기본 데모)', category: '첼로', coverStyle: 'crimson', instrument: '첼로', composer: 'L. v. Beethoven', artist: 'L. v. Beethoven', genre: '클래식', tags: ['데모', '연습'], bookmarks: [1], mins: 0 },
        { id: 'demo-piano', title: '환희의 송가 · 피아노 반주', category: '피아노', coverStyle: 'sky', instrument: '피아노', composer: 'L. v. Beethoven', genre: '클래식', tags: ['데모', '반주'], bookmarks: [], mins: 18 },
        { id: 'demo-flute', title: '환희의 송가 · 플루트', category: '플루트', coverStyle: 'cream', instrument: '플루트', composer: 'L. v. Beethoven', genre: '클래식', tags: ['데모'], bookmarks: [0, 2], mins: 95 },
        { id: 'demo-duo', title: '환희의 송가 · 첼로와 피아노', category: '첼로', coverStyle: 'sepia', instrument: '첼로', composer: 'L. v. Beethoven', artist: 'Joseph Haydn', genre: '클래식', tags: ['데모', '앙상블'], bookmarks: [], mins: 60 * 26 },
        { id: 'demo-strings', title: '환희의 송가 · 현악 합주', category: '기타', coverStyle: 'forest', instrument: '현악 합주', genre: '클래식', tags: ['데모', '앙상블'], bookmarks: [], mins: 60 * 50 },
        { id: 'demo-violin', title: '환희의 송가 · 바이올린', category: '기타', coverStyle: 'navy', instrument: '바이올린', genre: '클래식', tags: ['데모'], bookmarks: [], mins: 60 * 75 },
      ];
      for (const d of DEMOS) {
        for (let i = 0; i < 3; i++) await dbPut('files', { key: d.id + ':' + i, scoreId: d.id, idx: i, blob: blobs[i] });
        const score = {
          id: d.id, title: d.title, category: d.category, kind: 'image', pageCount: 3, pageDims: [dims, dims, dims], thumb,
          bookmarks: d.bookmarks || [], tags: d.tags || [], coverStyle: d.coverStyle, instrument: d.instrument, composer: d.composer, artist: d.artist || '',
          genre: d.genre, description: '트리니티스코어 기본 데모 악보', keywords: '데모, 환희의 송가', builtIn: true,
          createdAt: now - 60 * 60 * 24 * 7 - d.mins * 60000, updatedAt: now - d.mins * 60000, lastOpenedAt: now - d.mins * 60000,
        };
        await dbPut('scores', score);
      }
    }
    await dbPut('meta', { k: 'seeded', v: true });
  } catch (e) { console.warn('seedDemo skipped:', e); }
}

/* ==========================================================================
   열린 악보 탭 & 페이지 진입
   ========================================================================== */
function loadTabsState() {
  try {
    const raw = JSON.parse(localStorage.getItem('ts_tabs_v1') || 'null');
    if (raw && Array.isArray(raw.tabs)) { S.tabs = raw.tabs; S.tabIdx = raw.idx ?? 0; }
  } catch (e) {}
}
function saveTabsState() {
  try { localStorage.setItem('ts_tabs_v1', JSON.stringify({ tabs: S.tabs, idx: S.tabIdx })); } catch (e) {}
}
function pruneTabs() {
  S.tabs = S.tabs.filter((t) => t && (t.listId ? S.setlists.find((x) => x.id === t.listId) : S.scores.find((x) => x.id === t.scoreId && !x.deletedAt)));
  if (S.tabIdx >= S.tabs.length) S.tabIdx = S.tabs.length - 1;
  if (S.tabIdx < 0 && S.tabs.length) S.tabIdx = 0;
  saveTabsState();
}
function activeTab() { return S.tabs[S.tabIdx] || null; }
function buildEntries(tab) {
  if (!tab) return [];
  if (tab.listId) {
    const sl = S.setlists.find((x) => x.id === tab.listId);
    if (sl) {
      const out = [];
      for (const sid of sl.items) {
        const sc = S.scores.find((x) => x.id === sid && !x.deletedAt);
        if (!sc) continue;
        for (let p = 0; p < sc.pageCount; p++) out.push({ score: sc, p });
      }
      if (out.length) return out;
    }
  }
  const sc = S.scores.find((x) => x.id === tab.scoreId && !x.deletedAt);
  if (!sc) return [];
  const out = []; for (let p = 0; p < sc.pageCount; p++) out.push({ score: sc, p });
  return out;
}
function syncEntriesFromTab() {
  const tab = activeTab();
  S.entries = buildEntries(tab);
  S.idx = tab ? clamp(tab.page || 0, 0, Math.max(0, S.entries.length - 1)) : 0;
}
function currentEntry() { return S.entries[S.idx]; }

async function openScore(score, p = 0) {
  if (!score) return;
  const ex = S.tabs.findIndex((t) => !t.listId && t.scoreId === score.id);
  if (ex >= 0) { S.tabIdx = ex; S.tabs[ex].page = p; }
  else { S.tabs.push({ id: uid(), scoreId: score.id, page: p, listId: null }); S.tabIdx = S.tabs.length - 1; }
  score.lastOpenedAt = Date.now();
  try { await dbPut('scores', score); } catch (e) {}
  saveTabsState(); syncEntriesFromTab(); closeDrawer(); hidePop();
  setInkMode(false);
  renderTabs(); requestWake(); await renderStage();
  updateChrome();
}
async function openSetlistTab(sl) {
  if (!sl || !sl.items.length) { toast('곡목록이 비어 있어요'); return; }
  const first = sl.items.find((sid) => S.scores.find((x) => x.id === sid && !x.deletedAt));
  if (!first) { toast('불러올 악보가 없어요'); return; }
  S.tabs.push({ id: uid(), scoreId: first, listId: sl.id, page: 0 });
  S.tabIdx = S.tabs.length - 1;
  saveTabsState(); syncEntriesFromTab(); closeDrawer(); hidePop(); closeModal();
  renderTabs(); requestWake(); await renderStage();
}
function activateTab(i) {
  if (i < 0 || i >= S.tabs.length || i === S.tabIdx) return;
  S.tabIdx = i; saveTabsState(); syncEntriesFromTab(); renderTabs(); renderStage(); hidePop();
}
function closeTab(i) {
  if (i < 0 || i >= S.tabs.length) return;
  S.tabs.splice(i, 1);
  if (S.tabs.length === 0) S.tabIdx = -1;
  else if (S.tabIdx >= S.tabs.length) S.tabIdx = S.tabs.length - 1;
  else if (i < S.tabIdx) S.tabIdx -= 1;
  saveTabsState(); syncEntriesFromTab(); renderTabs(); renderStage();
}
async function closeTabsOfScore(scoreId) {
  let changed = false;
  for (let i = S.tabs.length - 1; i >= 0; i--) {
    if (S.tabs[i].scoreId === scoreId && !S.tabs[i].listId) { S.tabs.splice(i, 1); changed = true; }
  }
  if (changed) {
    if (S.tabs.length === 0) S.tabIdx = -1;
    else S.tabIdx = clamp(S.tabIdx, 0, S.tabs.length - 1);
    saveTabsState(); renderTabs();
  }
}
function setPage(idx, opts = {}) {
  const n = S.entries.length; if (!n) return;
  idx = clamp(idx, 0, n - 1);
  resetTempZoom(true);   // v16: 쪽을 넘기면 임시 핀치 확대는 저장된 크기(1.0×)로 깨끗이 복귀
  const prev = S.idx;
  S.idx = idx;
  const tab = activeTab(); if (tab) { tab.page = idx; saveTabsState(); }
  if (S.layout === 'scroll' && opts.scroll === false) { updateChrome(); return; }
  S.turnDir = idx > prev ? 1 : idx < prev ? -1 : 0;
  if (opts.render === false) updateChrome(); else renderStage();
}
function goPrev() { if (S.idx <= 0) { toast('첫 페이지입니다', 900); return; } stepDir(-1); }
function goNext() { if (S.idx >= S.entries.length - 1) { toast('마지막 페이지입니다', 900); return; } stepDir(1); }
function stepDir(dir) {
  const step = spreadActive() ? 2 : 1;
  if (dir < 0) { if (S.idx <= 0) { toast('첫 페이지입니다', 900); return; } setPage(Math.max(0, S.idx - step)); }
  else { if (S.idx >= S.entries.length - 1) { toast('마지막 페이지입니다', 900); return; } setPage(Math.min(S.entries.length - 1, S.idx + step)); }
}
function jumpPage(p) { setPage(p); }
function toggleUI(keepPop) {
  if (!keepPop) hidePop();
  if (!S.inkMode) $id('inkTray').classList.add('hidden');
  // v16: 전체 화면을 벗어나거나 들어갈 때 임시 확대·필기바 최소화 상태를 깨끗이 되돌린다
  resetTempZoom(true); $id('viewer').classList.remove('inkbar-mini');
  S.uiHidden = !S.uiHidden; $id('viewer').classList.toggle('ui-hidden', S.uiHidden);
  if (S.uiHidden) $id('inkTray').classList.add('hidden');
  metrics();
  if (S.entries.length) renderStage();
  if (S.uiHidden && !keepPop) toast('전체 화면 — 악보만 보여요. 화면을 한 번 탭하면 도구가 다시 보여요', 1500);
  else { if (S.entries.length) positionKnob(); }
}
/* 전체 화면 모드 켜기/끄기 (헤더의 전체화면 버튼 · 가운데 탭이 같은 함수를 쓴다) */
function setFullscreen(on) {
  if (!!S.uiHidden === !!on) return;
  toggleUI();
}

/* ------------------------------ 렌더링 ------------------------------ */
let renderSeq = 0;
let pendingRender = null;
let scrollObserver = null;
function scheduleRender(delay = 80) {
  clearTimeout(pendingRender); pendingRender = setTimeout(() => renderStage(), delay);
}
function metrics() {
  const topBar = $id('topBar'), tabBar = $id('tabBar');
  const chrome = topBar.offsetHeight + (tabBar.classList.contains('hidden') ? 0 : tabBar.offsetHeight);
  const inkShown = S.inkMode && !$id('inkBar').classList.contains('hidden');
  let top = chrome + (inkShown ? $id('inkBar').offsetHeight + 10 : 0);
  let bot;
  if (S.inkMode) bot = 42;
  else { const r = $id('bottomBar').getBoundingClientRect(); bot = Math.max(0, Math.round(window.innerHeight - r.top + 4)); }
  if (S.uiHidden) { top = 0; bot = 0; }
  const de = document.documentElement.style;
  de.setProperty('--chromeH', chrome + 'px');
  de.setProperty('--topH', top + 'px'); de.setProperty('--botH', bot + 'px');
  return { top, bot };
}
function scoreZoom(sc) { const z = sc ? Number(sc.fitZoom) : 1; return (z && z >= 0.5 && z <= 3) ? z : 1; }
function effZoom(ent) {
  // v12: 문서 전체 확대배율(scoreZoom) × 현재 페이지 확대(pageSize>160 → pageZoomFor)
  return scoreZoom(ent.score) * pageZoomFor(ent.score, ent.p);
}
/* 악보 레코드 저장(확대 배율·여백 자르기 설정·잉크 상자 캐시) — 재열기·새로고침 후에도 유지 */
const scoreZoomSaveTimers = new Map();
function saveScoreRecord(sc, immediate) {
  if (!sc) return;
  clearTimeout(scoreZoomSaveTimers.get(sc.id));
  const put = () => { scoreZoomSaveTimers.delete(sc.id); dbPut('scores', sc).catch((e) => console.error(e)); };
  if (immediate) put(); else scoreZoomSaveTimers.set(sc.id, setTimeout(put, 300));
}
const saveScoreZoom = saveScoreRecord;
function adjLabel(sc) {
  const c = Math.round(cropPct(sc));
  if (c <= 0) return '0% · 원본';
  if (c >= 160) return '160% · 음표만 꽉 차게' + (sc && sc.cropAuto ? ' · 자동' : '');
  return c + '% · 여백 자르기' + (sc && sc.cropAuto ? ' · 자동' : '');
}
function syncTrimUI(sc) {
  const ty = Math.round(trimYPct(sc)), tx = Math.round(trimXPct(sc));
  const ys = $id('trimYSlider'), yv = $id('trimYVal'), xs = $id('trimXSlider'), xv = $id('trimXVal');
  if (ys) ys.value = String(ty);
  if (yv) yv.textContent = ty + '%';
  if (xs) xs.value = String(tx);
  if (xv) xv.textContent = tx + '%';
}
function setScoreZoom(sc, z, opts = {}) {
  if (!sc) return 1;
  const v = Math.round(clamp(Number(z) || 1, 0.5, 3) * 100) / 100;
  if (Math.abs(scoreZoom(sc) - v) < 0.0001 && typeof sc.fitZoom === 'number') { if (opts.immediate) saveScoreZoom(sc, true); return v; }
  sc.fitZoom = v;
  saveScoreZoom(sc, !!opts.immediate);
  if (opts.live) applyLiveZoom(sc.id);
  if (opts.render !== false) scheduleRender(opts.render || 140);
  return v;
}
/* 슬라이더를 끄는 동안에는 다시 그리기 전이라도 즉시 커지고 작아지도록 배치만 바로 바꾼다(멈추면 선명하게 재렌더) */
function applyLiveZoom(scoreId) { applyLiveCrop(scoreId); }
/* 여백 조절·확대 슬라이더를 끄는 동안: 크롭 상자와 확대 배율만 바꿔 악보가 화면 안에서 즉시 커지고 작아지게 한다 */
function applyLiveCrop(scoreId) {
  const done = new Set();
  for (const l of S.layers) {
    if (l.scoreId !== scoreId) continue;
    const ent = S.entries[l.entryIdx]; if (!ent) continue;
    if (l.group) { if (!done.has(l.group)) { done.add(l.group); recalcGroup(l.group); } }
    else recalcLayer(l);
  }
  const st = $id('stage');
  if (S.layout !== 'half' && st.scrollWidth > st.clientWidth + 1) st.scrollLeft = Math.round((st.scrollWidth - st.clientWidth) / 2);
}
/* v12: 지금 2페이지 펼침면에서 좌/우 쪽을 고를 수 있는지 */
function adjSpreadDouble() { return spreadActive() && !!S.entries[S.idx + 1]; }
/* v13: '문서 전체' 조작 시 이전에 '현재 페이지'로 남긴 쪽별 override를 모두 지워 양쪽·전체 페이지가 똑같이 따라오게 한다 */
function clearPageOverrides(sc) {
  if (!sc) return false;
  let had = false;
  if (sc.pageSize && Object.keys(sc.pageSize).length) had = true;
  if (sc.pageAuto && Object.keys(sc.pageAuto).length) had = true;
  delete sc.pageSize; delete sc.pageAuto;
  return had;
}
/* v12: '문서 전체'면 현재 쪽, '현재 페이지'면 펼침면에서 고른 쪽(왼/오른쪽) */
function adjTargetEntry() {
  const ent = currentEntry(); if (!ent) return null;
  if (S.adjMode === 'page' && adjSpreadDouble() && S.adjSel === 1) return { ent: S.entries[S.idx + 1], idx: S.idx + 1 };
  return { ent, idx: S.idx };
}
function sizeLabel(sc, p, v) {
  const n = Math.round(v);
  if (n <= 0) return '0% 원본';
  if (n < 160) return n + '% 여백 자르기';
  if (n === 160) return '160% 음표만' + (pageAutoOn(sc, p) ? ' 자동' : '');
  return n + '% 확대 ' + Math.round(zoomFromSize(n) * 100) + '%';
}
function syncAdjustUI() {
  const cur = currentEntry(); const sc = cur ? cur.score : null;
  if (!adjSpreadDouble()) S.adjSel = 0;
  const tgt = adjTargetEntry();
  const tsc = tgt ? tgt.ent.score : sc, tp = tgt ? tgt.ent.p : 0;
  const sizeV = sc ? Math.round((S.adjMode === 'page' && tgt) ? pageSizeOf(tsc, tp) : docSizeOf(sc)) : 0;
  const ss = $id('sizeSlider'); if (ss) ss.value = String(sizeV);
  const sv = $id('sizeVal'); if (sv) sv.textContent = sc ? sizeLabel(tsc, tp, sizeV) : '0% · 원본';
  $$('#adjScope .seg-btn').forEach((b) => b.classList.toggle('on', b.dataset.scope === S.adjMode));
  // 펼침면 좌/우 쪽 선택 (현재 페이지 모드에서만)
  const pick = $id('adjPagePick');
  if (pick) {
    const two = adjSpreadDouble();
    pick.classList.toggle('hidden', !(S.adjMode === 'page' && two));
    if (two) {
      const b0 = pick.querySelector('[data-sel="0"]'), b1 = pick.querySelector('[data-sel="1"]');
      if (b0) { b0.textContent = (S.idx + 1) + '쪽'; b0.title = '왼쪽 쪽만'; b0.classList.toggle('on', S.adjSel === 0); }
      if (b1) { b1.textContent = (S.idx + 2) + '쪽'; b1.title = '오른쪽 쪽만'; b1.classList.toggle('on', S.adjSel === 1); }
    }
  }
  const ac = $id('btnAutoCrop');
  if (ac) ac.classList.toggle('on', !!(sc && (S.adjMode === 'page' ? (pageAutoOn(tsc, tp) && pageCropPct(tsc, tp) > 0) : (sc.cropAuto && cropPct(sc) > 0))));
  if (sc) syncTrimUI(sc);
  syncFillUI(sc);
  const zl = $id('chkZoomLock'); if (zl) zl.checked = !!S.zoomLock;
  const hint = $id('zoomLockHint'); if (hint) hint.textContent = S.zoomLock ? '켜면 손이 스쳐도 배율은 고정 — 두 손가락으로 잠깐 확대(오므리면 원래대로)만 돼요' : '끄면 두 손가락으로 자유롭게 확대 배율을 바꿀 수 있어요';
  const fsb = $id('btnPopFs'); if (fsb) { fsb.classList.toggle('on', !!S.uiHidden); const ft = fsb.querySelector('span'); if (ft) ft.textContent = S.uiHidden ? '도구 보기' : '전체화면'; }
  // '현재 페이지' 모드에서 조정 중인 쪽을 무대에 살짝 표시
  const selIdx = (S.adjMode === 'page' && tgt) ? tgt.idx : -1;
  for (const l of S.layers) l.holder.classList.toggle('adj-target', selIdx >= 0 && l.entryIdx === selIdx);
}
function syncFillUI(sc) {
  const fb = $id('btnFillMode'); if (fb) fb.classList.toggle('on', !!(sc && scoreFill(sc)));
  const zs = $id('zoomSlider'); if (zs) zs.value = String(Math.round(scoreZoom(sc) * 100));
  const zv = $id('zoomVal'); if (zv) zv.textContent = Math.round(scoreZoom(sc) * 100) + '%';
  const fh = $id('fillHint'); if (fh) fh.innerHTML = (sc && scoreFill(sc))
    ? '켜짐 — 위아래 빈 띠 없이 악보가 화면 높이를 꽉 채워요. 좌우로 조금 넘치면 <b>옆으로 밀어(드래그)</b> 보세요.'
    : '켜면 위아래 빈 띠가 사라지고 화면 높이를 꽉 채워요. <b>확대 배율</b>을 올리면 더 크게 볼 수 있어요.';
}

async function renderStage() {
  // 화면을 다시 그리기 전에 진행 중인 스와이프(드래그·슬라이드 애니메이션)를 먼저 정리해
  // 미리보기 레이어·래퍼가 고아가 되지 않게 한다 (회전·크기 변경 등).
  if (pendingSwipeFinish) finishPendingSwipe();
  if (swipe) { abortSwipe(swipe); swipe = null; }
  // v16: 다시 그리기는 새 래퍼를 만들기 때문에 임시 핀치 확대는 항상 1.0× 로 깨끗이 되돌린다(크롭·배율 계산은 그대로)
  if (tzActive() || tpinch || panTouch) resetTempZoom(true);
  const seq = ++renderSeq;
  const stage = $id('stage');
  if (scrollObserver) { try { scrollObserver.disconnect(); } catch (e) {} scrollObserver = null; }
  Array.from(stage.children).forEach((ch) => { if (ch.id !== 'stageEmpty') ch.remove(); });
  S.layers = [];
  if (!S.entries.length) {
    $id('stageEmpty').classList.remove('hidden');
    stage.style.display = 'block';
    applyStagePaper();
    metrics(); updateChrome(); return;
  }
  $id('stageEmpty').classList.add('hidden');
  const m = metrics();
  // 여백 자르기가 켜졌거나 전체 화면이면 잉크 경계 상자(종이색 포함)를 먼저 준비한다(없으면 저해상도 1회 측정 후 캐시)
  if (S.uiHidden || S.entries.some((e) => pageSizeOf(e.score, e.p) > 0)) await ensureInkBoxesForStage();
  if (seq !== renderSeq) return;
  if (S.layout === 'half') await renderHalf(seq, m);
  else if (S.layout === 'scroll') await renderScroll(seq, m);
  else await renderNormal(seq, m);
  applyStagePaper();
  updateFloatingChrome();
  updateChrome();
}
/* 떠 있는 메트로놈 탭이 악보를 가리게 되면(펼침면 크롭 등) 접어서 숨긴다 */
function updateFloatingChrome() {
  const metro = $id('edgeMetro'); if (!metro) return;
  let overlap = false;
  if (!S.uiHidden) {
    const mr = metro.getBoundingClientRect();
    if (mr.width && mr.height) {
      for (const l of S.layers) {
        const r = l.holder.getBoundingClientRect();
        if (r.width && r.left < mr.right - 4 && r.right > mr.left && r.top < mr.bottom && r.bottom > mr.top) { overlap = true; break; }
      }
    }
  }
  metro.classList.toggle('over-page', overlap);
}
/* 전체 화면일 때는 무대 배경을 악보의 종이색으로 맞춰 좌우 여백까지 악보가 화면 끝까지 이어진 것처럼 보이게 한다.
   v10: iPad PWA 상태바 영역(하얀/크림색 띠)까지 악보 종이색으로 이어지도록 html·body 배경과
   theme-color 메타까지 같은 종이색으로 실시간 갱신하고, 전체 화면을 끄면 앱 테마색으로 되돌린다. */
function paperColorNow() {
  if (S.theme === 'dark') return '#0B0D0A';
  const ent = currentEntry(); const ink = ent && inkBoxOf(ent.score, ent.p);
  return (ink && ink.bg) ? ink.bg : '#ffffff';
}
/* v17: 전체 화면 상단 회피 여백 — iPadOS 26.1+ 홈 화면 PWA 의 상태바 바로 아래에 시스템이 그리는
   '진행형 흐림 구역'을 염두에 둔 값. Daniel 님 iPad 스크린샷(2048×1535 = CSS 1024×768 @2x) 실측:
   상태바 글자 0~24px CSS + 아래로 갈수록 옅어지는 페이드 ~24~48px CSS(불투명존 0~약 30px) → 페이지에서 끌 수 없다.
   그 불투명존의 반 정도까지만 오선이 들어오도록 맨 위에 28px 을 비운다
   — iPad 안전영역 24px + 4px = 28px, 안전영역이 없는 환경에서도 28px. 안전영역이 더 깊은 기기(iPhone)에서는 그보다 아래.
   윗쪽 한정: 아래(0)·좌우(0) 여백은 v16 그대로라 화면 아래까지 악보가 꽉 찬다. */
const FS_TOP_CLEAR = 28;
function fsTopClear() {
  if (!S.uiHidden) return 0;
  let st = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-t'));
  if (!isFinite(st) || st < 0) st = 0;
  return Math.max(FS_TOP_CLEAR, Math.round(st) + 4);
}
function applyStagePaper() {
  const stage = $id('stage');
  if (!stage) return;
  const root = document.documentElement, body = document.body, meta = $('meta[name=theme-color]');
  if (!S.uiHidden) {
    stage.style.background = '';
    root.classList.remove('fullscreen-paper'); root.style.removeProperty('--paper-bg');
    root.style.background = ''; body.style.background = '';
    applyTheme();   // theme-color 메타·테마 칩을 원래 앱 테마색으로 복원
    return;
  }
  const color = paperColorNow();
  root.classList.add('fullscreen-paper');
  root.style.setProperty('--paper-bg', color);
  stage.style.background = color;
  root.style.background = color; body.style.background = color;
  if (meta) meta.setAttribute('content', color);
}

function scoreFill(sc) { return !!(sc && sc.fill); }
function scoreSpreadLone() { return spreadActive(); }

/* 한 장(또는 가로 2쪽)을 담는 .pages 래퍼를 만든다. 스와이프 미리보기(peek)와 본 화면이 같은 계산을 쓰도록 분리 */
function buildNormalWrap(idx, m, extraCls) {
  const stage = $id('stage');
  const sw = stage.clientWidth, sh = stage.clientHeight;
  // 전체 화면(집중 모드): 좌우·아래는 여백 0(화면 끝까지 꽉), 맨 위만 v17 상단 흐림 구역 회피 여백(≈28px)을 둔다
  const full = S.uiHidden;
  const padT = full ? fsTopClear() : m.top + 1, padB = full ? 0 : m.bot + 1, padX = full ? 0 : 2;
  const idxs = spreadActive() ? [idx, idx + 1].filter((i) => i < S.entries.length) : [idx];
  const double = idxs.length > 1;
  // v11: 2페이지 펼침면 모드에서 홀수 쪽수라 마지막 한 장만 남을 때도(단독 쪽)
  //   가운데로 키우지 않고 왼쪽 한쪽 슬롯 자리에만, 앞선 펼침면 한 쪽과 똑같은 스케일로 놓는다(오른쪽은 빈 종이색).
  const lone = !double && scoreSpreadLone();
  const wrap = document.createElement('div'); wrap.className = 'pages' + (double || lone ? ' spread' : '') + (lone ? ' lone' : '') + (extraCls ? ' ' + extraCls : '');
  wrap.style.padding = `${padT}px ${padX}px ${padB}px`;
  const fitH = Math.max(150, sh - padT - padB);
  const availW = Math.max(160, sw - padX * 2);
  const gap = (double || lone) ? SPREAD_GAP : 0;
  const layers = [];
  // v14: 2쪽 펼침면은 두 쪽을 거울 대칭 상자로 묶는다(같은 배율·같은 위아래 정렬·책등 여백 좌우 동일)
  const pairEnts = (double && idxs.length === 2) ? idxs.map((i) => S.entries[i]) : null;
  const pairTs = (pairEnts && pairCropAligned(pairEnts[0], pairEnts[1])) ? pairTargetBoxes(pairEnts) : null;
  let j = 0;
  for (const i of idxs) {
    const ent = S.entries[i]; if (!ent) continue;
    const z = effZoom(ent);
    const box = cropBoxFor(ent.score, ent.p, pairTs ? pairTs[j] : null);
    j++;
    const layer = makeLayer(ent, i, availW, fitH, z, box);
    wrap.appendChild(layer.holder);
    layers.push(layer);
  }
  if (layers.length) {
    const fill = layers.some((l) => { const e = S.entries[l.entryIdx]; return e && scoreFill(e.score); });
    const group = { layers, availW, maxH: fitH, gap, fill, slots: lone ? 2 : layers.length, pair: !!pairTs };
    for (const l of layers) l.group = group;
    if (lone) {
      // 오른쪽 빈 슬롯: 보이지 않는 같은 폭의 빈 자리(종이색 배경만 남음) → 왼쪽 한쪽 자리에 고정
      const blank = document.createElement('div'); blank.className = 'page-blank';
      wrap.appendChild(blank); layers[0].blank = blank;
    }
    fitGroup(group);
  }
  return { wrap, layers };
}

async function renderNormal(seq, m) {
  const stage = $id('stage'); stage.style.display = 'flex';
  const { wrap, layers } = buildNormalWrap(S.idx, m, '');
  if (S.turnDir && S.anim) {
    wrap.classList.add(S.anim === 'stack' ? 'stack-in' : 'slide-in');
    wrap.style.setProperty('--from', ((S.turnDir < 0 ? -1 : 1) * (S.anim === 'stack' ? 26 : 46)) + 'px');
  }
  stage.appendChild(wrap);
  for (const l of layers) drawLayer(l, seq);
  S.turnDir = 0;
  await new Promise((r) => requestAnimationFrame(r));
  // 확대 상태: 페이지가 화면보다 넓으면 가운데(악보 중심)가 보이도록 가로 스크롤을 맞춘다
  if (seq === renderSeq && stage.scrollWidth > stage.clientWidth + 1) stage.scrollLeft = Math.round((stage.scrollWidth - stage.clientWidth) / 2);
}

/* 레이어 그룹(한 장 또는 2쪽 펼침면)을 슬롯에 맞춘다.
   · 1쪽(슬롯 1개): maxW×maxH 안에 fit(contain) — 이전 그대로
   · 2쪽 펼침면: 쪽마다 자기 슬롯((availW - gap)/2) 안에 맞춘다(v12) → 두 쪽이 같은 여백이면 같은 배율이고,
     '현재 페이지'로 한 쪽만 여백을 자르면 그 쪽만 슬롯 안에서 커진다(옆 쪽·책등 침범 없음: holder overflow:hidden)
   · fill(화면 꽉 채우기): 가로 상한을 무시하고 maxH를 100% 채운다(약간 넘치는 가로는 가운데 정렬·스크롤/드래그로 이동)
   · slots(단독 쪽=2): 펼침면 한쪽 슬롯 폭을 기준으로 2쪽 펼침면과 똑같은 배율을 쓴다 */
function fitGroup(g) {
  const layers = g.layers;
  const wh = layers.map((l) => {
    const ent = S.entries[l.entryIdx] || {};
    const dims = getDims(ent.score, ent.p);
    const dx = Math.max(0.001, l.box.x1 - l.box.x0), dy = Math.max(0.001, l.box.y1 - l.box.y0);
    return { w: dims.w * dx, h: dims.h * dy };
  });
  const slots = Math.max(1, g.slots || layers.length);
  const slotW = (g.availW - g.gap * (slots - 1)) / slots;
  let ks;
  if (layers.length === 1) {
    const a = wh[0].w / wh[0].h;
    if (g.fill && isFinite(g.maxH)) ks = [g.maxH / wh[0].h];
    else if (slots > 1) ks = [Math.min(slotW / wh[0].w, g.maxH / wh[0].h)];
    else ks = [Math.max(140, Math.min(g.availW, g.maxH * a)) / wh[0].w];
  } else {
    ks = wh.map((x) => (g.fill && isFinite(g.maxH)) ? g.maxH / x.h : Math.min(slotW / x.w, g.maxH / x.h));
  }
  layers.forEach((l, j) => {
    const ent = S.entries[l.entryIdx] || {};
    let z = effZoom(ent);
    if (S.layout === 'half') z = Math.min(z, 1.45);
    l.zUsed = z;
    l.aspect = wh[j].w / wh[j].h;
    l.baseW = wh[j].w * ks[j]; l.baseH = wh[j].h * ks[j];
    l.cssW = l.baseW * z; l.cssH = l.baseH * z;
    applyLayerGeometry(l);
    if (l.blank) l.blank.style.width = l.cssW + 'px';
  });
}
/* 레이어 하나의 크롭 기하: 크롭 상자 안의 내용을 maxW×maxH 안에 fit-contain */
function layerFit(ent, maxW, maxH, box) {
  const dims = getDims(ent.score, ent.p);
  const dx = box.x1 - box.x0, dy = box.y1 - box.y0;
  const aspect = (dims.w * dx) / (dims.h * dy);
  const fitW = Math.max(140, Math.min(maxW, maxH * aspect));
  return { aspect, fitW, fitH: fitW / aspect };
}
/* holder 는 '잘라낸 보이는 영역' 크기(cssW×cssH)이고, 그 안의 .page-plane 은 페이지 전체를 그린 캔버스를
   크롭 상자에 맞춰 밀어 넣어 overflow:hidden 으로 잘라 낸다. 필기 좌표(페이지 정규화 0..1)는
   페이지 전체를 기준으로 하므로, 크롭을 바꿔도 캔버스와 함께 통째로 움직여 같은 음표 위에 그대로 남는다. */
function applyLayerGeometry(l) {
  l.holder.style.width = l.cssW + 'px'; l.holder.style.height = l.cssH + 'px';
  if (l.halfPos) {
    l.holder.style.left = '50%'; l.holder.style.marginLeft = (-l.cssW / 2) + 'px';
    l.holder.style.top = l.halfPos === 'bottom' ? (-l.cssH / 2) + 'px' : '0px';
  }
  const dx = l.box.x1 - l.box.x0, dy = l.box.y1 - l.box.y0;
  l.planeW = l.cssW / dx; l.planeH = l.cssH / dy;
  l.plane.style.width = l.planeW + 'px'; l.plane.style.height = l.planeH + 'px';
  l.plane.style.left = (-l.box.x0 * l.planeW) + 'px'; l.plane.style.top = (-l.box.y0 * l.planeH) + 'px';
}
function recalcLayer(l) {
  if (l.group) return recalcGroup(l.group);
  const ent = S.entries[l.entryIdx]; if (!ent) return;
  l.box = cropBoxFor(ent.score, ent.p);
  fitGroup({ layers: [l], availW: l.maxW, maxH: l.maxH, gap: 0, fill: false, slots: 1 });
}
function recalcGroup(g) {
  // v14: 펼침면이면 두 쪽을 거울 대칭 상자로 다시 묶어 함께 갱신한다(한쪽 override면 각자)
  const ents = g.layers.map((l) => S.entries[l.entryIdx]);
  const pairTs = (g.pair && ents.length === 2 && pairCropAligned(ents[0], ents[1])) ? pairTargetBoxes(ents) : null;
  g.layers.forEach((l, j) => { const ent = ents[j]; if (ent) l.box = cropBoxFor(ent.score, ent.p, pairTs ? pairTs[j] : null); });
  g.fill = g.layers.some((l) => { const e = S.entries[l.entryIdx]; return e && scoreFill(e.score); });
  fitGroup(g);
}
function makeLayer(ent, entryIdx, maxW, maxH, zUsed = 1, box = FULL_BOX, halfPos = null) {
  const holder = document.createElement('div'); holder.className = 'page-holder';
  holder.dataset.entry = String(entryIdx); holder.dataset.page = String(ent.p);
  const plane = document.createElement('div'); plane.className = 'page-plane';
  const pc = document.createElement('canvas'); pc.className = 'pdf-canvas';
  const ic = document.createElement('canvas'); ic.className = 'ink-canvas';
  plane.append(pc, ic); holder.appendChild(plane);
  const layer = { entryIdx, scoreId: ent.score.id, page: ent.p, holder, plane, pc, ic,
    maxW, maxH, box, zUsed: zUsed || 1, aspect: 1, baseW: 0, baseH: 0,
    cssW: 0, cssH: 0, halfPos, planeW: 0, planeH: 0, ready: false, group: null, blank: null };
  S.layers.push(layer);
  fitGroup({ layers: [layer], availW: maxW, maxH, gap: 0, fill: false, slots: 1 });
  return layer;
}

async function drawLayer(layer, seq) {
  if (!layer || layer.drawing) return;
  layer.drawing = true;
  const ent = S.entries[layer.entryIdx]; if (!ent) return;
  try {
    const dims = getDims(ent.score, ent.p);
    // 페이지 전체(플레인)를 그리므로 해상도는 플레인 크기 기준. 너무 큰 캔버스는 면적 상한으로 줄인다
    let pxW = Math.min(Math.round(layer.planeW * DPR() * 1.35), 2600);
    const est = pxW * pxW * (dims.h / dims.w);
    if (est > 6.5e6) pxW = Math.round(pxW * Math.sqrt(6.5e6 / est));
    await renderPageCanvas(ent.score, ent.p, layer.pc, Math.max(200, pxW));
    if (seq !== undefined && seq !== renderSeq) return;
    const ann = await getAnn(ent.score.id, ent.p);
    if (seq !== undefined && seq !== renderSeq) return;
    layer.ready = true; redrawInk(layer, ann.items);
  } catch (e) { console.error('page render error', e); toast('페이지를 그리지 못했어요: ' + (e.message || e)); }
  finally { layer.drawing = false; }
  if (S.layout !== 'scroll') prefetchAround();
}

let prefetching = false;
async function prefetchAround() {
  if (prefetching) return; const i = S.idx + (spreadActive() ? 2 : 1);
  const ent = S.entries[i]; if (!ent) return;
  prefetching = true;
  try { if (ent.score.kind === 'pdf') await getPdfPage(ent.score, ent.p); else await getImageBitmap(ent.score, ent.p); } catch (e) {}
  prefetching = false;
}

/* 절반반(위=다음 쪽, 아래=현재 쪽) 래퍼를 만든다. 스와이프 미리보기와 본 화면이 같은 계산을 쓰도록 분리 */
function buildHalfWrap(idx, m, extraCls) {
  const stage = $id('stage');
  const sh = stage.clientHeight; const sw = stage.clientWidth;
  const full = S.uiHidden;
  const wrap = document.createElement('div'); wrap.className = 'half-wrap' + (extraCls ? ' ' + extraCls : '');
  const topClear = full ? fsTopClear() : 0;
  wrap.style.paddingTop = (full ? topClear : m.top) + 'px'; wrap.style.paddingBottom = (full ? 0 : m.bot) + 'px';
  const topBox = document.createElement('div'); topBox.className = 'half top';
  const botBox = document.createElement('div'); botBox.className = 'half bottom';
  wrap.append(topBox, botBox);
  const entBot = S.entries[idx]; const entTop = S.entries[idx + 1];
  const layers = [];
  if (!entBot) return { wrap, layers };
  const avail = sh - (full ? topClear : m.top + m.bot);
  const maxH = Math.max(120, avail - 2);
  const maxW = sw - (full ? 0 : 4);

  if (entTop) {
    const zTop = Math.min(effZoom(entTop), 1.45);
    const layer = makeLayer(entTop, idx + 1, maxW, maxH, zTop, cropBoxFor(entTop.score, entTop.p), 'top');
    layer.holder.style.position = 'absolute';
    layer.holder.style.boxShadow = 'none';
    topBox.appendChild(layer.holder); layers.push(layer);
  } else { topBox.innerHTML = '<div class="half-hint">마지막 페이지입니다</div>'; }

  const zBot = Math.min(effZoom(entBot), 1.45);
  const layer2 = makeLayer(entBot, idx, maxW, maxH, zBot, cropBoxFor(entBot.score, entBot.p), 'bottom');
  layer2.holder.style.position = 'absolute';
  layer2.holder.style.boxShadow = 'none';
  botBox.appendChild(layer2.holder); layers.push(layer2);
  return { wrap, layers };
}

async function renderHalf(seq, m) {
  const stage = $id('stage'); stage.style.display = 'block';
  const { wrap, layers } = buildHalfWrap(S.idx, m, '');
  stage.appendChild(wrap);
  for (const l of layers) drawLayer(l, seq);
}

async function renderScroll(seq, m) {
  const stage = $id('stage'); stage.style.display = 'block';
  const sw = stage.clientWidth;
  const full = S.uiHidden;
  const wrap = document.createElement('div'); wrap.className = 'scroll-wrap';
  wrap.style.padding = full ? `${fsTopClear()}px 0 0` : `${m.top + 2}px 2px ${m.bot + 2}px`;
  stage.appendChild(wrap);
  const n = S.entries.length;
  let curLayer = null;
  let maxW = 0;
  const base = Math.min(sw - (full ? 0 : 4), 1024);
  for (let i = 0; i < n; i++) {
    const ent = S.entries[i];
    const z = effZoom(ent);
    const box = cropBoxFor(ent.score, ent.p);
    const layer = makeLayer(ent, i, base, Infinity, z, box);
    wrap.appendChild(layer.holder);
    if (layer.cssW > maxW) maxW = layer.cssW;
    if (i === S.idx) curLayer = layer;
  }
  // 확대된 쪽이 화면보다 넓으면 가운데가 보이도록 스크롤 영역을 넓힌다(양끝까지 팬 가능)
  if (maxW + (full ? 0 : 4) > sw) wrap.style.width = Math.round(maxW + (full ? 0 : 4)) + 'px';
  if (window.IntersectionObserver) {
    scrollObserver = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (en.isIntersecting) {
          const layer = S.layers.find((l) => l.holder === en.target);
          if (layer) { drawLayer(layer, seq); scrollObserver.unobserve(en.target); }
        }
      }
    }, { root: stage, rootMargin: '700px 0px 700px 0px' });
    for (const l of S.layers) scrollObserver.observe(l.holder);
  } else {
    for (const l of S.layers) drawLayer(l, seq);
  }
  await new Promise((r) => requestAnimationFrame(r));
  if (seq === renderSeq && curLayer) {
    // v17: 전체 화면에서는 스크롤도 맨 위 28px 회피 여백 아래에서 시작한다(첫 쪽이 불투명 띠 안으로 올라가지 않게)
    const top = curLayer.holder.offsetTop - (full ? fsTopClear() : m.top) - 8;
    stage.scrollTop = Math.max(0, top);
    if (stage.scrollWidth > stage.clientWidth + 1) stage.scrollLeft = Math.round((stage.scrollWidth - stage.clientWidth) / 2);
  }
}

let scrollTick = null;
function onStageScroll() {
  if (S.layout !== 'scroll' || scrollTick) return;
  scrollTick = requestAnimationFrame(() => {
    scrollTick = null;
    if (S.layout !== 'scroll') return;
    const stage = $id('stage'); const mid = stage.scrollTop + stage.clientHeight / 2;
    let best = S.idx, bd = Infinity;
    for (const l of S.layers) {
      const c = l.holder.offsetTop + l.holder.offsetHeight / 2;
      const d = Math.abs(c - mid);
      if (d < bd) { bd = d; best = l.entryIdx; }
    }
    if (best !== S.idx) {
      S.idx = best; const tab = activeTab(); if (tab) { tab.page = best; saveTabsState(); }
      updateChrome();
    }
  });
}

/* ------------------------------ 화면 갱신 ------------------------------ */
function renderTabs() {
  const bar = $id('tabBar');
  bar.innerHTML = '';
  S.tabs.forEach((t, i) => {
    let title = '(삭제된 악보)';
    if (t.listId) { const sl = S.setlists.find((x) => x.id === t.listId); title = '♪ ' + (sl ? sl.name : '곡목록'); }
    else { const sc = S.scores.find((x) => x.id === t.scoreId); if (sc) title = sc.title; }
    const el = document.createElement('div'); el.className = 'tab' + (i === S.tabIdx ? ' active' : '');
    el.dataset.i = String(i); el.setAttribute('role', 'tab');
    el.innerHTML = `<span class="tt">${esc(title)}</span><button class="tx" title="탭 닫기"><svg class="ic"><use href="#i-x"/></svg></button>`;
    el.addEventListener('click', (e) => {
      if (e.target.closest('.tx')) { e.stopPropagation(); closeTab(i); }
      else activateTab(i);
    });
    bar.appendChild(el);
  });
  const show = S.tabs.length > 0;
  bar.classList.toggle('hidden', !show);
  const act = bar.querySelector('.tab.active');
  if (act) { try { bar.scrollLeft = Math.max(0, act.offsetLeft - 60); } catch (e) {} }
}

function updateDots() {
  const dotsBox = $id('pageDots'); const n = S.entries.length;
  if (!n) { dotsBox.classList.add('hidden'); return; }
  dotsBox.classList.remove('hidden');
  const track = $id('dotsTrack');
  if (track.children.length !== n) {
    track.innerHTML = '';
    for (let i = 0; i < n; i++) { const d = document.createElement('div'); d.className = 'dot'; d.dataset.i = String(i); track.appendChild(d); }
  }
  $$('.dot', track).forEach((d, i) => d.classList.toggle('on', i === S.idx));
  positionKnob();
}
function positionKnob() {
  const n = S.entries.length; if (n < 1) return;
  const track = $id('dotsTrack'); const dots = $$('.dot', track); if (!dots.length) return;
  const box = $id('pageDots').getBoundingClientRect(); const knob = $id('dotsKnob');
  const f = dots[0].getBoundingClientRect(); const l = dots[n - 1].getBoundingClientRect();
  if (!box.width || !f.width) return;
  const cy = f.top + f.height / 2 - box.top; knob.style.top = cy + 'px';
  let x;
  if (n === 1) x = box.width / 2;
  else { const cx0 = f.left + f.width / 2 - box.left; const cx1 = l.left + l.width / 2 - box.left; x = cx0 + (cx1 - cx0) * (S.idx / (n - 1)); }
  knob.style.left = x + 'px';
}

function updateChrome() {
  const ent = currentEntry();
  if (!ent) {
    $id('vTitle').textContent = '트리니티스코어'; $id('vMeta').textContent = '';
    $id('pageDots').classList.add('hidden');
    $id('edgePrev').classList.add('hidden'); $id('edgeNext').classList.add('hidden');
    updateUndoButtons();
    return;
  }
  $id('vTitle').textContent = ent.score.title;
  $id('vMeta').textContent = `(${S.idx + 1}/${S.entries.length})`;
  updateDots();
  // 좌우 < > 떠 있는 화살표는 악보를 가려서 항상 숨긴다(가장자리 탭·스와이프·페달로 넘김)
  $id('edgePrev').classList.add('hidden');
  $id('edgeNext').classList.add('hidden');
  // 페이지 팝오버 상태 동기화
  $$('#popPage .pg-tile[data-layout]').forEach((b) => {
    const l = b.dataset.layout; let on = false;
    if (l === 'single') on = S.layout === 'single' && !S.double;
    else if (l === 'double') on = spreadActive();
    else on = S.layout === l;
    b.classList.toggle('on', on);
  });
  $$('#popPage .pg-tile[data-anim]').forEach((b) => {
    const a = b.dataset.anim;
    const on = a === 'half' ? S.layout === 'half' : (S.layout !== 'half' && S.anim === a);
    b.classList.toggle('on', on);
  });
  const cd = $id('chkDouble'); if (cd) cd.checked = S.double;
  syncAdjustUI();
  // 즐겨찾기 목록이 열려 있으면 갱신
  if (!$id('popFav').classList.contains('hidden')) renderFavList();
  if (!$id('popPage').classList.contains('hidden') && !$id('pgOrderPane').classList.contains('hidden') && !popPageBuilt) buildPgThumbs();
  if (!$id('popPage').classList.contains('hidden') && !$id('pgBookPane').classList.contains('hidden')) buildBookPane();
  updateUndoButtons();
}

/* ==========================================================================
   필기(주석) 드로잉
   ========================================================================== */
function drawItem(ctx, it, w, h) {
  if (it.type === 'pen' || it.type === 'hi') drawStroke(ctx, it, w, h);
  else if (it.type === 'stamp') drawStamp(ctx, it, w, h);
  else if (it.type === 'text') drawTextItem(ctx, it, w, h);
  else if (it.type === 'shape') drawShape(ctx, it, w, h);
}
/* v16 필기 민감도 최대: 선 두기울기 공식 — 가벼운 펜 압력(pressure 0.01~)이라도 최소 두께를 보장하고,
   라이브 점묵 그리기(appendStrokePoints·drawFirstPoint)와 최종 다시 그리기(drawStroke)가 똑같은 값을 쓴다 */
function strokeWidthPx(st, w, pr) {
  if (st.type === 'hi') return Math.max(1, st.size * w * 2.4);
  const p = (pr == null) ? 0.5 : pr;
  return Math.max(1.4, st.size * w * (0.62 + p * 0.95));
}
function drawStroke(ctx, st, w, h) {
  const pts = st.pts; if (!pts || !pts.length) return;
  const alpha = st.alpha == null ? 1 : st.alpha;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = st.color; ctx.fillStyle = st.color;
  ctx.globalAlpha = (st.type === 'hi' ? 0.36 : 1) * alpha;
  if (pts.length === 1) {
    const r = Math.max(0.9, strokeWidthPx(st, w, pts[0][2]) / 2); ctx.beginPath(); ctx.arc(pts[0][0] * w, pts[0][1] * h, r, 0, Math.PI * 2); ctx.fill(); ctx.restore(); return;
  }
  // v13: 점 사이를 중점(quadratic) 곡선으로 이어 빠른 펜 입력에서도 각진 느낌 없이 매끄럽게
  let sx = pts[0][0] * w, sy = pts[0][1] * h;
  for (let i = 1; i < pts.length; i++) {
    const q = pts[i], nx = pts[i + 1];
    const ex = nx ? ((q[0] + nx[0]) / 2) * w : q[0] * w, ey = nx ? ((q[1] + nx[1]) / 2) * h : q[1] * h;
    ctx.lineWidth = strokeWidthPx(st, w, q[2]);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(q[0] * w, q[1] * h, ex, ey); ctx.stroke();
    sx = ex; sy = ey;
  }
  ctx.restore();
}
/* v16 필기 민감도: 사실상 같은 좌표(0.02px 미만)만 거른다 — 짧은 점·꺾임·꾸멈표도 하나도 안 버린다 */
const INK_MIN_PX = 0.02;
/* v16: 첫 접촉(pointerdown) 순간 바로 보이게 점을 찍고, 획이 이어질 때마다 그 구간만 바로 캔버스에 그린다 */
function drawFirstPoint(d) {
  const it = d.item; const layer = d.layer; if (!it.pts || !it.pts.length) return;
  const c = layer.ic; const w = c.width, h = c.height; if (!w || !h) return;
  const pt = it.pts[0]; const pr = pt[2] == null ? 0.5 : pt[2];
  const ctx = c.getContext('2d'); ctx.save(); ctx.fillStyle = it.color;
  ctx.globalAlpha = (it.type === 'hi' ? 0.36 : 1) * (it.alpha == null ? 1 : it.alpha);
  const r = Math.max(0.9, strokeWidthPx(it, w, pr) / 2);
  ctx.beginPath(); ctx.arc(pt[0] * w, pt[1] * h, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  d.lastPr = pr; d.dotDrawn = true;
}
function appendStrokePoints(d, layer, evs) {
  const c = layer.ic; const w = c.width, h = c.height; if (!w || !h) return;
  const ctx = c.getContext('2d');
  const pts = d.item.pts; const it = d.item;
  if (!d.rect) d.rect = layer.holder.getBoundingClientRect();   // v16: 획 시작 때 잰 레이아웃을 재사용(점마다 레이아웃 읽기 제거)
  const alpha = it.alpha == null ? 1 : it.alpha;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = it.color;
  ctx.globalAlpha = (it.type === 'hi' ? 0.36 : 1) * alpha;
  for (const ev of evs) {
    const pt = normalizedFromRect(ev, layer, d.rect);
    const prev = pts[pts.length - 1];
    if (Math.abs(pt[0] - prev[0]) * layer.planeW < INK_MIN_PX && Math.abs(pt[1] - prev[1]) * layer.planeH < INK_MIN_PX) continue;
    // 펜 압력은 살짝 섞어(지수 평활) 폭이 떨지 않고 자연스럽게 변하게
    const prRaw = (ev.pointerType === 'pen' && ev.pressure > 0) ? ev.pressure : 0.5;
    const pr = d.lastPr == null ? prRaw : (d.lastPr * 0.35 + prRaw * 0.65);
    d.lastPr = pr; pt[2] = pr;
    pts.push(pt);
    ctx.lineWidth = strokeWidthPx(it, w, pr);
    const cx = prev[0] * w, cy = prev[1] * h;
    const ex = ((prev[0] + pt[0]) / 2) * w, ey = ((prev[1] + pt[1]) / 2) * h;
    const sx = d.lastMid ? d.lastMid[0] : pts[0][0] * w, sy = d.lastMid ? d.lastMid[1] : pts[0][1] * h;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(cx, cy, ex, ey); ctx.stroke();
    d.lastMid = [ex, ey];
  }
  ctx.restore();
}
function drawStamp(ctx, it, w, h) {
  const cx = it.x * w, cy = it.y * h, sp = it.size * w;
  const alpha = it.alpha == null ? 1 : it.alpha;
  if (it.glyph === '𝄐') {
    ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = it.color; ctx.fillStyle = it.color; ctx.lineWidth = Math.max(1.4, sp * 0.11); ctx.lineCap = 'round';
    const r = sp * 0.52, ac = cy - sp * 0.16;
    ctx.beginPath(); ctx.arc(cx, ac, r, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, ac + r * 0.95, Math.max(1.1, sp * 0.11), 0, Math.PI * 2); ctx.fill();
    ctx.restore(); return;
  }
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = it.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(sp)}px "Noto Music","Bravura","Noto Sans Symbols 2","Noto Sans Symbols","Segoe UI Symbol","Apple Symbols","DejaVu Sans","Noto Serif KR",serif`;
  ctx.fillText(it.glyph, cx, cy); ctx.restore();
}
function drawTextItem(ctx, it, w, h) {
  const sp = it.size * w; const alpha = it.alpha == null ? 1 : it.alpha;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.font = `600 ${Math.round(sp)}px "Pretendard","Noto Sans KR",sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const tw = ctx.measureText(it.text).width; const px = it.x * w, py = it.y * h;
  const pad = sp * 0.3;
  ctx.fillStyle = 'rgba(255,253,249,.82)'; roundRect(ctx, px - pad, py - sp * 0.72, tw + pad * 2, sp * 1.44, sp * 0.35); ctx.fill();
  ctx.fillStyle = it.color; ctx.fillText(it.text, px, py); ctx.restore();
}

function drawShape(ctx, it, w, h) {
  const x1 = it.x1 * w, y1 = it.y1 * h, x2 = it.x2 * w, y2 = it.y2 * h;
  const alpha = it.alpha == null ? 1 : it.alpha;
  ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = it.color; ctx.fillStyle = it.color;
  ctx.lineWidth = Math.max(1.2, it.size * w); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (it.shape === 'arrow') {
    const ang = Math.atan2(y2 - y1, x2 - x1); const len = Math.max(10, it.size * w * 4.5);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - len * Math.cos(ang - 0.45), y2 - len * Math.sin(ang - 0.45));
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - len * Math.cos(ang + 0.45), y2 - len * Math.sin(ang + 0.45)); ctx.stroke();
  } else if (it.shape === 'circle') {
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2;
    ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(2, rx), Math.max(2, ry), 0, 0, Math.PI * 2); ctx.stroke();
  } else if (it.shape === 'rect') {
    ctx.beginPath(); ctx.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)); ctx.stroke();
  } else if (it.shape === 'cresc' || it.shape === 'wedge' || it.shape === 'decresc') {
    const open = Math.max(5, Math.min(Math.abs(x2 - x1) * 0.22, 120));
    const ym = y1;
    ctx.beginPath();
    if (it.shape === 'decresc') { ctx.moveTo(x1, ym - open); ctx.lineTo(x2, ym); ctx.lineTo(x1, ym + open); }
    else { ctx.moveTo(x2, ym - open); ctx.lineTo(x1, ym); ctx.lineTo(x2, ym + open); }
    ctx.stroke();
  } else if (it.shape === 'slur') {
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const dx = x2 - x1, dy = y2 - y1; const len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len, ny = dx / len; if (ny > 0) { nx = -nx; ny = -ny; }
    const bow = Math.min(len * 0.26, 90);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx + nx * bow, my + ny * bow, x2, y2); ctx.stroke();
  }
  ctx.restore();
}
function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
function redrawInk(layer, items) {
  const dpr = DPR(); const c = layer.ic;
  // 잉크 캔버스는 페이지 전체(플레인) 크기 — 크롭이면 플레인이 커져 그만큼 선명해진다
  let w = Math.max(1, Math.round(layer.planeW * dpr));
  if (w > 2800) w = 2800;
  const h = Math.max(1, Math.round(w * (layer.planeH / Math.max(1, layer.planeW))));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const ctx = c.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
  for (const it of items) drawItem(ctx, it, w, h);
}
function layerByEntry(idx) { return S.layers.find((l) => l.entryIdx === idx); }

/* ------------------------------ 포인터 입력 ------------------------------ */
const ptrs = new Map();
let draw = null, erasing = null, pinch = null, tapInfo = null;

function normalizedFromRect(e, layer, r) {
  const b = layer.box || FULL_BOX; const dx = b.x1 - b.x0, dy = b.y1 - b.y0;
  const u = (e.clientX - r.left) / Math.max(1, r.width), v = (e.clientY - r.top) / Math.max(1, r.height);
  // 화면(잘라낸 영역) 위 좌표 → 페이지 전체 정규화 좌표 (필기는 언제나 페이지 0..1 기준으로 저장)
  const x = clamp(b.x0 + u * dx, b.x0 - 0.02 * dx, b.x1 + 0.02 * dx);
  const y = clamp(b.y0 + v * dy, b.y0 - 0.02 * dy, b.y1 + 0.02 * dy);
  const pr = (e.pointerType === 'pen' && e.pressure > 0) ? e.pressure : 0.5;
  return [clamp(x, -0.02, 1.02), clamp(y, -0.02, 1.02), pr];
}
function normalizedFromEvent(e, layer) { return normalizedFromRect(e, layer, layer.holder.getBoundingClientRect()); }
function strokeWidthNorm() { return S.size / 560; }
function hiWidthNorm() { return (S.size * 1.5) / 560; }

async function addHistoryAdd(layer, item) {
  const ann = await getAnn(layer.scoreId, layer.page); const h = hist(ann.key);
  ann.items.push(item); h.undo.push({ type: 'add', index: ann.items.length - 1, item }); h.redo.length = 0;
  saveAnn(ann.key); updateUndoButtons();
}
async function eraseItemAt(layer, index) {
  const ann = await getAnn(layer.scoreId, layer.page); const h = hist(ann.key);
  const item = ann.items.splice(index, 1)[0]; h.undo.push({ type: 'erase', index, item }); h.redo.length = 0;
  redrawInk(layer, ann.items); saveAnn(ann.key); updateUndoButtons();
}

/* ------------------------------ v16: 필기모드 임시 핀치 확대 ------------------------------ */
/* '확대 잠금'(배율 고정)과 별개로, 필기모드에서는 두 손가락으로 잠깐 크게 확대해 작은 기호를 쓰고
   오므리면(배율 <= 1.08×) 또는 두 번 톡 치면 정확히 1.0× — 저장된 v15 크롭/확대 그대로 — 로 돌아온다.
   확대는 무대 안의 현재 악보 묶음(.pages)에 CSS transform 만 걸기 때문에 캔버스·필기 좌표(정규화)·크롭/여백
   계산은 전혀 건드리지 않는다. 필기 좌표는 holder.getBoundingClientRect() 기준이라 확대 중에도 손끝 밑 음표에 정확히 대응한다. */
const TZ = { k: 1, tx: 0, ty: 0 };
const TZ_MIN = 1, TZ_MAX = 3.5, TZ_SNAP = 1.08, TZ_THRESH = 14; // TZ_THRESH(px): 두 손가락 거리 변화가 이만큼 넘어야 확대 시작 — 미세 접촉 오작동 0
let tpinch = null, panTouch = null, inkTapInfo = null, inkLastTap = null, tzAnimTimer = null, zoomLastTap = null, tzFbPts = null, tzFbPan = null, tzHintShown = false;
function tzActive() { return TZ.k > 1.001; }
function tzWrap() { return currentWrapEl(); }
/* v19: 두 손가락 좌표 — 포인터 이벤트의 터치가 우선, 없으면 touch 이벤트 폴백 좌표 */
function tzTouchPoints() {
  const ts = Array.from(ptrs.values()).filter((p) => p.type === 'touch');
  if (ts.length >= 2) return ts;
  if (tzFbPts && tzFbPts.length >= 2) return tzFbPts;
  return ts;
}
function tzBadgeUpdate() {
  const b = $id('tzBadgeTxt');
  if (b) b.textContent = (Math.round(TZ.k * 10) / 10).toFixed(1) + '× · 원래대로';
}
function applyTempZoom(anim) {
  const wrap = tzWrap(); const viewer = $id('viewer');
  if (!tzActive() && Math.abs(TZ.tx) < 0.01 && Math.abs(TZ.ty) < 0.01) {
    if (wrap) { wrap.style.transform = ''; wrap.style.transformOrigin = ''; wrap.style.transition = ''; wrap.style.willChange = ''; }
    viewer.classList.remove('tz-on'); return;
  }
  viewer.classList.add('tz-on');
  tzBadgeUpdate();
  if (!wrap) return;
  wrap.style.transformOrigin = '0 0';
  wrap.style.transition = anim ? 'transform .2s cubic-bezier(.2,.8,.2,1)' : 'none';
  wrap.style.transform = `translate3d(${TZ.tx.toFixed(2)}px,${TZ.ty.toFixed(2)}px,0) scale(${TZ.k.toFixed(4)})`;
  wrap.style.willChange = 'transform';
}
function resetTempZoom(instant) {
  tpinch = null; panTouch = null; tzFbPts = null; tzFbPan = null; zoomLastTap = null;
  clearTimeout(tzAnimTimer);
  const was = tzActive() || Math.abs(TZ.tx) >= 0.01 || Math.abs(TZ.ty) >= 0.01;
  TZ.k = 1; TZ.tx = 0; TZ.ty = 0;
  if (!was) { applyTempZoom(false); return; }
  applyTempZoom(!instant);
  if (!instant) tzAnimTimer = setTimeout(() => { applyTempZoom(false); }, 260);
}
function tzClampAxis(t, o, size, view) {
  if (size <= view + 0.5) return (view - size) / 2 - o;   // 화면보다 작으면 가운데
  return clamp(t, view - o - size, -o);                   // 왼쪽 끝 <= 0, 오른쪽 끝 >= 화면
}
function tzBox() {
  const wrap = tzWrap(); if (!wrap) return null;
  const r = wrap.getBoundingClientRect();
  return { ox: r.left - TZ.tx, oy: r.top - TZ.ty, wc: r.width / TZ.k, hc: r.height / TZ.k };
}
function startTempPinch(pts) {
  const ts = (pts && pts.length >= 2) ? pts : tzTouchPoints(); if (ts.length < 2) return;
  const bx = tzBox(); if (!bx) return;
  tpinch = { d0: Math.max(10, Math.hypot(ts[0].x - ts[1].x, ts[0].y - ts[1].y)),
    mid0: { x: (ts[0].x + ts[1].x) / 2, y: (ts[0].y + ts[1].y) / 2 },
    k0: TZ.k, tx0: TZ.tx, ty0: TZ.ty, box: bx, snap: false, active: false };
}
function updateTempPinch(pts) {
  if (!tpinch) return;
  const ts = (pts && pts.length >= 2) ? pts : tzTouchPoints(); if (ts.length < 2) return;
  const d = Math.hypot(ts[0].x - ts[1].x, ts[0].y - ts[1].y);
  const mid = { x: (ts[0].x + ts[1].x) / 2, y: (ts[0].y + ts[1].y) / 2 };
  const dd = d - tpinch.d0;
  // v19: 두 손가락 거리 변화가 임계치(14px)를 넘기 전에는 아무 변화도 주지 않는다 — 손이 스치거나 미세하게 흔들릴 때 오작동 0
  if (!tpinch.active) {
    if (Math.abs(dd) < TZ_THRESH) return;
    tpinch.active = true;
  }
  // 임계치를 넘긴 만큼만 반영해 확대가 1.0×(또는 k0)에서 끊김 없이 시작
  const dEff = Math.max(1, tpinch.d0 + (dd > 0 ? dd - TZ_THRESH : dd + TZ_THRESH));
  const raw = tpinch.k0 * dEff / tpinch.d0;
  const k = clamp(raw, TZ_MIN, TZ_MAX);
  if (raw <= TZ_SNAP) tpinch.snap = true; else if (raw > TZ_SNAP + 0.08) tpinch.snap = false;
  if (k <= 1.0005) { TZ.k = 1; TZ.tx = 0; TZ.ty = 0; applyTempZoom(false); return; }
  const bx = tpinch.box, st = $id('stage');
  const cx = (tpinch.mid0.x - (bx.ox + tpinch.tx0)) / tpinch.k0;
  const cy = (tpinch.mid0.y - (bx.oy + tpinch.ty0)) / tpinch.k0;
  let tx = mid.x - bx.ox - k * cx, ty = mid.y - bx.oy - k * cy;
  tx = tzClampAxis(tx, bx.ox, k * bx.wc, st.clientWidth);
  ty = tzClampAxis(ty, bx.oy, k * bx.hc, st.clientHeight);
  TZ.k = k; TZ.tx = tx; TZ.ty = ty;
  applyTempZoom(false);
  // v19: 처음 한 번만 짧게 안내(전체 화면·일반 열람 모두)
  if (!S.inkMode && !tzHintShown && TZ.k > 1.08) { tzHintShown = true; toast('임시 확대 중 — 오므리면 원래 크기로 돌아와요', 1500); }
}
function endTempPinch(remainTouch) {
  if (!tpinch) return;
  const snap = tpinch.snap || TZ.k <= TZ_SNAP + 0.002;
  tpinch = null;
  if (snap) { resetTempZoom(false); return; }
  if (TZ.k <= 1.0005) { resetTempZoom(true); return; }
  // v19: 두 손가락 중 하나를 떼면 남은 손가락으로 바로 이어서 팬(쪽 넘김·탭 전환 없음)
  const rem = (remainTouch && remainTouch[0]) || null;
  if (rem && tzActive()) {
    panTouch = { id: rem.id, x: rem.x, y: rem.y, tx: TZ.tx, ty: TZ.ty };
    if (!S.inkMode) tapInfo = { id: rem.id, x: rem.x, y: rem.y, t: 0, moved: true, zoomTap: true };
  }
}
/* v19: 일반 열람·전체 화면에서 임시 확대 중 한 손가락 톡 — 두 번 톡이면 원래 크기로 복귀(한 번 톡은 아무 일도 안 함) */
function handleZoomTap(ti) {
  const now = performance.now();
  const dbl = zoomLastTap && (now - zoomLastTap.t < 340) && Math.hypot(ti.x - zoomLastTap.x, ti.y - zoomLastTap.y) < 44;
  zoomLastTap = { t: now, x: ti.x, y: ti.y };
  if (dbl) { zoomLastTap = null; if (tzActive()) { resetTempZoom(false); toast('원래 크기로 돌아왔어요', 1000); } }
}
function tzPanTo(tx0, ty0, dx, dy) {
  const bx = tzBox(); if (!bx) return;
  const st = $id('stage');
  TZ.tx = tzClampAxis(tx0 + dx, bx.ox, TZ.k * bx.wc, st.clientWidth);
  TZ.ty = tzClampAxis(ty0 + dy, bx.oy, TZ.k * bx.hc, st.clientHeight);
  applyTempZoom(false);
}
/* 전체 화면 필기바 최소화 — 첫 획을 그리면 스스로 접혀 악보를 가리지 않고, 오른쪽 아래 미니 펜 버튼으로 다시 연다 */
function setInkBarMini(mini) {
  const on = !!mini && S.inkMode && S.uiHidden;
  $id('viewer').classList.toggle('inkbar-mini', on);
  if (on) { buildInkTray(null); hidePop(); }
}
/* 필기모드의 손가락 톡(그리지 않는 터치): 두 번 톡 = 임시 확대 복귀, 전체 화면에서는 양끝=쪽 넘김·가운데=필기바 접기/펼치기 */
function handleInkTap(ti) {
  const now = performance.now();
  const dbl = inkLastTap && (now - inkLastTap.t < 340) && Math.hypot(ti.x - inkLastTap.x, ti.y - inkLastTap.y) < 44;
  inkLastTap = { t: now, x: ti.x, y: ti.y };
  if (dbl) { inkLastTap = null; if (tzActive()) { resetTempZoom(false); toast('원래 크기로 돌아왔어요', 1000); } return; }
  if (!S.uiHidden) return;
  const st = $id('stage'); const sr = st.getBoundingClientRect();
  const vx = sr.width ? (ti.x - sr.left) / sr.width : 0.5;
  if (!tzActive() && vx < 0.14) { stepDir(-1); return; }
  if (!tzActive() && vx > 0.86) { stepDir(1); return; }
  setInkBarMini(!$id('viewer').classList.contains('inkbar-mini'));
}

function wireStagePointer() {
  const stage = $id('stage');
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    const isTouch = e.pointerType === 'touch';
    // v16 팜 가드: 펜으로 쓰는 중 들어오는 다른 포인터(손바닥·손가락)는 획을 끊지 않고 그냥 무시한다.
    //   (손가락으로 그리는 중 두 번째 손가락이 오면 핀치로 전환한다 — 아래 touchCount>=2)
    if (draw && draw.pointerId !== e.pointerId && draw.pointerType !== 'touch') return;
    const holder = e.target.closest('.page-holder');
    const layer = holder ? S.layers.find((l) => l.holder === holder) : null;
    ptrs.set(e.pointerId, { id: e.pointerId, type: e.pointerType, x: e.clientX, y: e.clientY });
    const touchCount = Array.from(ptrs.values()).filter((p) => p.type === 'touch').length;
    if (touchCount >= 2) {
      // v16: 필기모드에서는 '확대 잠금'과 무관하게 두 손가락 임시 확대(오므리면 원래 크기로 복귀)
      // v19: 전체 화면·일반 열람·분할화면에서도 확대 잠금 ON 이면 두 손가락 임시 핀치 확대(1.0~3.5×, 14px 임계치) + 팬
      if (S.inkMode || S.zoomLock) { if (!tpinch) startTempPinch(); }
      else startPinch();
      if (draw) abortDraw();
      panTouch = null; inkTapInfo = null; tzFbPan = null;
      if (!S.inkMode) {
        // v19: 한 손가락으로 시작된 스와이프·탭 추적은 취소 — 핀치 뒤에 쪽이 넘어가거나 탭으로 처리되지 않게
        if (swipe) { abortSwipe(swipe); swipe = null; }
        tapInfo = null;
      }
      return;
    }
    const canDraw = S.inkMode && S.tool !== 'none' && layer && (!isTouch || !S.penOnly);
    if (canDraw) {
      e.preventDefault();
      // 전체 화면 필기: 첫 획을 그리기 시작하면 떠 있는 필기바를 접어 악보 맨 위 줄을 가리지 않게 한다
      if (S.uiHidden && S.inkMode) setInkBarMini(true);
      if (S.tool === 'stamp') { placeStamp(layer, e); return; }
      if (S.tool === 'text') { placeText(layer, e); return; }
      if (S.tool === 'eraser') {
        erasing = { layer, pointerId: e.pointerId };
        try { stage.setPointerCapture(e.pointerId); } catch (err) {}
        eraseAt(layer, e.clientX, e.clientY); return;
      }
      const rect = layer.holder.getBoundingClientRect();
      if (S.tool === 'shape') {
        const [x, y] = normalizedFromRect(e, layer, rect);
        const item = { type: 'shape', shape: S.shape, x1: x, y1: y, x2: x, y2: y, color: S.color, size: S.size / 560, alpha: S.alpha };
        draw = { kind: 'shape', layer, item, pointerId: e.pointerId, rect };
        try { stage.setPointerCapture(e.pointerId); } catch (err) {}
        return;
      }
      const [x, y, pr] = normalizedFromRect(e, layer, rect);
      const item = { type: S.tool === 'hi' ? 'hi' : 'pen', color: S.color, size: S.tool === 'hi' ? hiWidthNorm() : strokeWidthNorm(), alpha: S.alpha, pts: [[x, y, pr]] };
      draw = { kind: 'stroke', layer, item, pointerId: e.pointerId, pointerType: e.pointerType, rect, lastMid: null, lastPr: null };
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      // v16: 손이 닿는 순간 바로 점을 찍는다 — 짧은 점·꾸밈표도 한 번에 보인다
      drawFirstPoint(draw);
      return;
    }
    // v16: 필기모드에서 그리지 않는 손가락(펜 전용 모드의 손가락)은 쪽 넘김·전체화면 토글을 하지 않는다.
    //   임시 확대로 키운 상태면 한 손가락으로 끌어 옮기고(팬), 짧게 톡 치면 두 번 톡=복귀 / 가운데=필기바 접기·펼치기
    if (S.inkMode && isTouch) {
      inkTapInfo = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
      if (tzActive()) {
        panTouch = { id: e.pointerId, x: e.clientX, y: e.clientY, tx: TZ.tx, ty: TZ.ty };
        try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      }
      return;
    }
    // v19: 임시 확대(1.0× 초과) 중 일반 열람·전체 화면에서 한 손가락 = 악보 이동(팬). 쪽 넘김 스와이프 없음
    if (!S.inkMode && tzActive()) {
      panTouch = { id: e.pointerId, x: e.clientX, y: e.clientY, tx: TZ.tx, ty: TZ.ty };
      tapInfo = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false, zoomTap: true };
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    finishPendingSwipe();
    if (swipe) abortSwipe(swipe);
    tapInfo = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
    swipe = newSwipeTrack(e);
  });

  stage.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId); if (p) { p.x = e.clientX; p.y = e.clientY; }
    if (pinch) { updatePinch(); return; }
    if (tpinch) { e.preventDefault(); updateTempPinch(); return; }
    if (panTouch && e.pointerId === panTouch.id) {
      e.preventDefault();
      if (inkTapInfo && inkTapInfo.id === e.pointerId && Math.hypot(e.clientX - inkTapInfo.x, e.clientY - inkTapInfo.y) > 10) inkTapInfo.moved = true;
      if (tapInfo && tapInfo.id === e.pointerId && Math.hypot(e.clientX - tapInfo.x, e.clientY - tapInfo.y) > 10) tapInfo.moved = true;
      tzPanTo(panTouch.tx, panTouch.ty, e.clientX - panTouch.x, e.clientY - panTouch.y);
      return;
    }
    if (draw && e.pointerId === draw.pointerId) {
      e.preventDefault();
      const layer = draw.layer;
      if (draw.kind === 'shape') {
        const [x, y] = normalizedFromRect(e, layer, draw.rect || layer.holder.getBoundingClientRect());
        draw.item.x2 = x; draw.item.y2 = y;
        const ann = annCache.get(layer.scoreId + ':' + layer.page);
        redrawInk(layer, (ann ? ann.items : []).concat([draw.item]));
        return;
      }
      const evs = (e.getCoalescedEvents && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e];
      appendStrokePoints(draw, layer, evs);
      return;
    }
    if (erasing && e.pointerId === erasing.pointerId) { e.preventDefault(); eraseAt(erasing.layer, e.clientX, e.clientY); return; }
    if (inkTapInfo && inkTapInfo.id === e.pointerId && Math.hypot(e.clientX - inkTapInfo.x, e.clientY - inkTapInfo.y) > 10) inkTapInfo.moved = true;
    if (swipe && swipe.id === e.pointerId) {
      if (tapInfo && tapInfo.id === e.pointerId && Math.hypot(e.clientX - tapInfo.x, e.clientY - tapInfo.y) > SWIPE_SLOP) tapInfo.moved = true;
      handleSwipeMove(e, swipe);
    }
  });

  // v13: Apple Pencil 등 고주파 입력 — pointerrawupdate가 있으면 합쳐지기 전 점을 바로 받는다(같은 점은 거리 필터가 거름)
  if ('onpointerrawupdate' in window) {
    stage.addEventListener('pointerrawupdate', (e) => {
      if (!draw || e.pointerId !== draw.pointerId || draw.kind !== 'stroke') return;
      if (e.cancelable) e.preventDefault();
      appendStrokePoints(draw, draw.layer, [e]);
    });
  }

  function endPointer(e) {
    ptrs.delete(e.pointerId);
    const cancelled = e.type === 'pointercancel';
    const touchLeft = Array.from(ptrs.values()).filter((p) => p.type === 'touch');
    if (pinch && touchLeft.length < 2) { pinch = null; scheduleRender(60); }
    if (tpinch && touchLeft.length < 2) endTempPinch(touchLeft);
    if (panTouch && e.pointerId === panTouch.id) panTouch = null;
    if (draw && e.pointerId === draw.pointerId) {
      const d = draw; draw = null;
      if (d.kind === 'shape') {
        if (Math.hypot((d.item.x2 - d.item.x1) * d.layer.planeW, (d.item.y2 - d.item.y1) * d.layer.planeH) > 8) {
          addHistoryAdd(d.layer, d.item).then(() => redrawInk(d.layer, annCache.get(d.layer.scoreId + ':' + d.layer.page).items));
        } else { redrawInk(d.layer, annCache.get(d.layer.scoreId + ':' + d.layer.page)?.items || []); }
        return;
      }
      // v13: 점을 한 번 찍어도(포인트 1개) 점·쉼표로 바로 저장 — 예전엔 2점 이상만 저장해서 짧은 점이 사라졌다
      // v16: pointercancel 이라도 그릴 때까지 그린 것은 버리지 않고 저장. 손을 떼는 순간 지금 그린 획을 동기로 바로 완성해 보여 준다
      if (d.item.pts.length >= 1) {
        const cached = annCache.get(d.layer.scoreId + ':' + d.layer.page);
        if (cached) redrawInk(d.layer, cached.items.concat([d.item]));
        addHistoryAdd(d.layer, d.item).then(() => redrawInk(d.layer, annCache.get(d.layer.scoreId + ':' + d.layer.page).items));
      } else { redrawInk(d.layer, annCache.get(d.layer.scoreId + ':' + d.layer.page)?.items || []); }
      return;
    }
    if (erasing && e.pointerId === erasing.pointerId) { erasing = null; return; }
    if (inkTapInfo && inkTapInfo.id === e.pointerId) {
      const ti = inkTapInfo; inkTapInfo = null;
      if (!cancelled && !ti.moved && performance.now() - ti.t < 450) handleInkTap(ti);
      return;
    }
    if (swipe && swipe.id === e.pointerId) { const tr = swipe; swipe = null; finishSwipe(tr, cancelled ? null : e, cancelled); }
    if (tapInfo && tapInfo.id === e.pointerId) {
      const ti = tapInfo; tapInfo = null;
      if (ti.zoomTap) {
        // v19: 임시 확대 중 한 손가락 톡 — 두 번 톡 = 원래대로, 한 번 톡은 아무 일도 안 함(쪽 넘김·도구 전환 금지)
        if (!cancelled && !ti.moved && ti.t && performance.now() - ti.t < 450) handleZoomTap(ti);
        return;
      }
      const dt = performance.now() - ti.t;
      if (!cancelled && !ti.moved && dt < 500) {
        if (S.uiHidden) {
          // v13 전체 화면: 탭 위치를 '쪽'이 아니라 '화면' 기준으로 나눈다 — 확대(180~200%)해서 쪽이 화면보다 넓어도
          // 화면 오른쪽 28% = 다음 쪽, 왼쪽 28% = 이전 쪽, 가운데 44% = 도구 다시 보기(해제). 항상 100% 넘어간다.
          const sr = stage.getBoundingClientRect();
          const vx = sr.width ? (ti.x - sr.left) / sr.width : 0.5;
          if (vx > 0.72) { stepDir(1); return; }
          if (vx < 0.28) { stepDir(-1); return; }
          toggleUI();
          return;
        }
        if (openPopId) { hidePop(); return; }
        const el = document.elementFromPoint(ti.x, ti.y);
        const holderEl = el && el.closest ? el.closest('.page-holder') : null;
        const r = holderEl ? holderEl.getBoundingClientRect() : stage.getBoundingClientRect();
        const fx = r.width ? (ti.x - r.left) / r.width : 0.5;
        if (S.gesture) {
          if (fx < 0.25) stepDir(-1); else if (fx > 0.75) stepDir(1); else toggleUI();
        } else toggleUI();
      }
    }
  }
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);
  stage.addEventListener('scroll', onStageScroll, { passive: true });
  stage.addEventListener('dblclick', (e) => { e.preventDefault(); e.stopPropagation(); });
  // Safari 두 손가락 제스처(브라우저 페이지 확대)는 항상 막는다 — 확대는 앱이 직접 처리(확대 잠금 해제 시 핀치·휠)
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => document.addEventListener(ev, (e) => { e.preventDefault(); }, { passive: false }));
  // v16: 필기모드에서 애플 펜슬·손가락 획이 Safari 기본 동작(선택·스크리블·스크롤)에 채이지 않게 touchstart 도 바로 막는다
  //   (두 손가락 이상일 때는 핀치 확대를 위해 그대로 둔다)
  // v19: touch 이벤트 폴백 — 포인터 이벤트가 오지 않는 WebView/브라우저에서도 두 손가락 핀치 확대·팬이 동작한다.
  //   포인터 이벤트가 정상이면 ptrs 에 터치가 먼저 들어와 있어(touchstart 보다 pointerdown 이 먼저) 이 폴백을 타지 않는다.
  const ptrTouchCount = () => Array.from(ptrs.values()).filter((p) => p.type === 'touch').length;
  stage.addEventListener('touchstart', (e) => {
    const ts = e.touches ? Array.from(e.touches) : [];
    if (ts.length >= 2 && ptrTouchCount() < 2 && (S.inkMode || S.zoomLock)) {
      if (e.cancelable) e.preventDefault();
      tzFbPts = [{ x: ts[0].clientX, y: ts[0].clientY }, { x: ts[1].clientX, y: ts[1].clientY }];
      tzFbPan = null; panTouch = null;
      if (!tpinch) startTempPinch(tzFbPts);
      if (draw) abortDraw();
      if (!S.inkMode) { if (swipe) { abortSwipe(swipe); swipe = null; } tapInfo = null; }
      return;
    }
    // v19: 폴백 환경에서 임시 확대 중 새 한 손가락 = 팬
    if (ts.length === 1 && tzActive() && ptrTouchCount() === 0 && !S.inkMode) {
      if (e.cancelable) e.preventDefault();
      const t = ts[0];
      tzFbPan = { id: t.identifier, x: t.clientX, y: t.clientY, tx: TZ.tx, ty: TZ.ty };
      return;
    }
    if (!S.inkMode) return;
    if (ts.length === 1 && e.cancelable) e.preventDefault();
  }, { passive: false });
  stage.addEventListener('touchmove', (e) => {
    const ts = e.touches ? Array.from(e.touches) : [];
    if (tzFbPts) {
      if (e.cancelable) e.preventDefault();
      if (ts.length >= 2) {
        tzFbPts = [{ x: ts[0].clientX, y: ts[0].clientY }, { x: ts[1].clientX, y: ts[1].clientY }];
        if (tpinch) updateTempPinch(tzFbPts);
      }
      return;
    }
    if (tzFbPan) {
      const t = ts.find((x) => x.identifier === tzFbPan.id);
      if (t) { if (e.cancelable) e.preventDefault(); tzPanTo(tzFbPan.tx, tzFbPan.ty, t.clientX - tzFbPan.x, t.clientY - tzFbPan.y); }
    }
  }, { passive: false });
  const tzFbEnd = (e) => {
    const ts = e.touches ? Array.from(e.touches) : [];
    if (tzFbPts) {
      tzFbPts = null;
      const rem = ts[0];
      if (tpinch) endTempPinch(rem ? [{ id: rem.identifier, x: rem.clientX, y: rem.clientY }] : []);
      if (rem && tzActive()) {
        panTouch = null;
        tzFbPan = { id: rem.identifier, x: rem.clientX, y: rem.clientY, tx: TZ.tx, ty: TZ.ty };
      }
      return;
    }
    if (tzFbPan && !ts.some((x) => x.identifier === tzFbPan.id)) tzFbPan = null;
  };
  stage.addEventListener('touchend', tzFbEnd, { passive: true });
  stage.addEventListener('touchcancel', tzFbEnd, { passive: true });
  // 연속 탭(더블탭)으로 인한 브라우저 확대 방지
  let lastTapEnd = 0, lastTapX = 0, lastTapY = 0;
  stage.addEventListener('touchend', (e) => {
    if (e.touches && e.touches.length) return;
    const t = e.changedTouches && e.changedTouches[0]; if (!t) return;
    const now = performance.now();
    if (now - lastTapEnd < 320 && Math.hypot(t.clientX - lastTapX, t.clientY - lastTapY) < 36) { e.preventDefault(); lastTapEnd = 0; return; }
    lastTapEnd = now; lastTapX = t.clientX; lastTapY = t.clientY;
  }, { passive: false });
  // 트랙패드 핀치·Ctrl+휠: 브라우저 확대를 막고, 확대 잠금이 꺼져 있을 때만 배율을 바꾼다
  window.addEventListener('wheel', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    if (S.zoomLock) return;
    const ent = currentEntry(); if (!ent) return;
    const cur = scoreZoom(ent.score);
    const nz = Math.round(clamp(cur + (e.deltaY < 0 ? 0.05 : -0.05), 0.5, 3) * 100) / 100;
    if (Math.abs(nz - cur) < 0.001) return;
    setScoreZoom(ent.score, nz, { live: true, render: 140 });
    syncAdjustUI();
  }, { passive: false });
}
function abortDraw() { if (draw && draw.kind === 'stroke') { const l = draw.layer; const cached = annCache.get(l.scoreId + ':' + l.page); if (cached) redrawInk(l, cached.items); } draw = null; erasing = null; tapInfo = null; inkTapInfo = null; if (swipe) { abortSwipe(swipe); swipe = null; } }

function startPinch() {
  if (S.zoomLock) return;
  const ts = Array.from(ptrs.values()).filter((p) => p.type === 'touch'); if (ts.length < 2) return;
  const ent = currentEntry(); if (!ent) return;
  pinch = { d0: Math.max(10, Math.hypot(ts[0].x - ts[1].x, ts[0].y - ts[1].y)), z0: scoreZoom(ent.score) };
}
function updatePinch() {
  if (S.zoomLock) { pinch = null; return; }
  const ts = Array.from(ptrs.values()).filter((p) => p.type === 'touch'); if (ts.length < 2) return;
  const ent = currentEntry(); if (!ent) return;
  const d = Math.hypot(ts[0].x - ts[1].x, ts[0].y - ts[1].y);
  const z = Math.round(clamp(pinch.z0 * d / pinch.d0, 0.5, 3) * 100) / 100;
  if (Math.abs(z - scoreZoom(ent.score)) > 0.03) { setScoreZoom(ent.score, z, { live: true, render: 140 }); syncAdjustUI(); }
}

/* ------------------------------ 스와이프 페이지 넘김 ------------------------------ */
/* 기본 배율(가로 스크롤 없음): 페이지가 손가락을 따라 움직이고, 기준을 넘으면 현재 쪽이 밀려 나가고
   다음(이전) 쪽이 반대편에서 밀려 들어온다. 기준 미달이면 탄성 있게 원위치.
   확대 상태(가로 스크롤 있음): 화면은 먼저 패닝되고, 가장자리에서 더 당기면 그때 쪽을 넘긴다.
   세로 스크롤 모드: 기존 세로 스크롤만 한다(가로 스와이프 넘김 없음). */
const SWIPE_SLOP = 10;        // px: 이 이상 움직이면 탭이 아니라 스와이프/팬
const SWIPE_EDGE_PX = 72;     // 확대 상태 가장자리에서 이만큼 더 당기면 쪽 넘김
const OVERFLOW_EPS = 6;       // px: 이 이하의 가로 미세 오버플로(반올림·서브픽셀 1~5px)는 '넘침 없음'으로 본다 — 스와이프가 팬에 먹히지 않게
const FS_FLICK_VX = 0.5, FS_FLICK_PX = 40; // 전체 화면 확대 상태: 이보다 빠른 플릭은 가장자리까지 안 가도 쪽 넘김
let swipe = null;             // 진행 중인 포인터의 스와이프 추적
let pendingSwipeFinish = null; // 커밋/복귀 애니메이션을 서둘러 끝내야 할 때 부르는 함수

/* v13: 세로(portrait) 화면에서는 '2페이지 펼침면' 설정이 켜져 있어도 한 쪽만 크게 보여 준다. 가로로 돌리면 다시 펼침면 */
function isPortraitView() { return window.innerHeight > window.innerWidth + 1; }
function spreadActive() { return !!(S.double && S.layout === 'single' && !isPortraitView()); }
function turnStepSize() { return spreadActive() ? 2 : 1; }
function turnTarget(turn) {
  const n = S.entries.length; if (!n) return -1;
  const step = turnStepSize();
  const t = turn > 0 ? Math.min(n - 1, S.idx + step) : Math.max(0, S.idx - step);
  return t === S.idx ? -1 : t;
}
function currentWrapEl() {
  const stage = $id('stage');
  for (const ch of stage.children) {
    if (!ch.classList) continue;
    if (!ch.classList.contains('pages') && !ch.classList.contains('half-wrap')) continue;
    if (ch.classList.contains('swipe-peek') || ch.classList.contains('swipe-cur')) continue;
    return ch;
  }
  return null;
}
function clearWrapAnim(wrap) {
  if (!wrap) return;
  wrap.classList.remove('stack-in', 'slide-in');
  wrap.style.animation = 'none';
}
function newSwipeTrack(e) {
  const stage = $id('stage');
  return {
    id: e.pointerId, x0: e.clientX, y0: e.clientY, sl: stage.scrollLeft, st: stage.scrollTop,
    axis: null, mode: null, turn: 0, dragX: 0, W: stage.clientWidth,
    wrap: null, peek: null, peekLayers: [], captured: false,
    samples: [{ t: performance.now(), x: e.clientX }],
  };
}
function swipeVelocity(tr, xNow) {
  const now = performance.now();
  const ss = tr.samples.filter((s) => now - s.t < 110);
  if (!ss.length) return 0;
  const a = ss[0]; const dt = Math.max(1, now - a.t);
  return (xNow - a.x) / dt; // px/ms
}
function removePeek(tr) {
  if (!tr) return;
  if (tr.peek) { tr.peek.remove(); tr.peek = null; }
  if (tr.peekLayers && tr.peekLayers.length) {
    const gone = tr.peekLayers; S.layers = S.layers.filter((l) => gone.indexOf(l) < 0);
    tr.peekLayers = [];
  }
}
function beginSwipeDrag(tr) {
  tr.wrap = currentWrapEl();
  if (!tr.wrap) return false;
  clearWrapAnim(tr.wrap);
  tr.wrap.classList.add('swipe-cur');
  $id('stage').classList.add('swiping');
  return true;
}
function buildSwipePeek(tr, turn) {
  if (tr.peek) return;
  const target = turnTarget(turn); if (target < 0) return;
  const m = metrics();
  const res = S.layout === 'half' ? buildHalfWrap(target, m, 'swipe-peek') : buildNormalWrap(target, m, 'swipe-peek');
  if (!res || !res.wrap) return;
  res.wrap.classList.add('swipe-peek');
  $id('stage').appendChild(res.wrap);
  tr.peek = res.wrap; tr.peekLayers = res.layers;
  for (const l of res.layers) drawLayer(l, renderSeq);
}
function applySwipeDrag(tr, rawDx) {
  const W = tr.W || $id('stage').clientWidth;
  const turn = rawDx < 0 ? 1 : -1;
  if (tr.turn !== turn) { removePeek(tr); tr.turn = turn; }
  const target = turnTarget(turn);
  let d = clamp(rawDx, -W, W);
  if (target < 0) {
    d = clamp(rawDx * 0.26, -W * 0.3, W * 0.3); // 첫/마지막 쪽: 고무줄 저항
  } else {
    buildSwipePeek(tr, turn);
  }
  tr.dragX = d;
  if (tr.wrap) tr.wrap.style.transform = `translate3d(${d}px,0,0)`;
  if (tr.peek) tr.peek.style.transform = `translate3d(${d + turn * W}px,0,0)`;
}
function startEdgePull(tr, turn) {
  tr.mode = 'edge'; tr.turn = turn; tr.dragX = 0;
  tr.wrap = currentWrapEl();
  if (tr.wrap) clearWrapAnim(tr.wrap);
}
function handleSwipeMove(e, tr) {
  const stage = $id('stage');
  const dx = e.clientX - tr.x0, dy = e.clientY - tr.y0;
  const dist = Math.hypot(dx, dy);
  const now = performance.now();
  tr.samples.push({ t: now, x: e.clientX });
  while (tr.samples.length > 2 && now - tr.samples[1].t > 140) tr.samples.shift();

  if (!tr.axis) {
    if (dist < SWIPE_SLOP) return;
    tr.axis = Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v';
    if (tr.axis === 'h') {
      if (S.layout === 'scroll' || openPopId) tr.mode = 'pan';
      else {
        const rawMax = Math.max(0, stage.scrollWidth - stage.clientWidth);
        const max = rawMax > OVERFLOW_EPS ? rawMax : 0;                 // 1~6px 미세 오버플로는 없는 것으로
        const canPan = max > 0 && ((dx < 0 && tr.sl < max - 1) || (dx > 0 && tr.sl > 1));
        if (canPan) tr.mode = 'pan';
        else if (max > 0) startEdgePull(tr, dx < 0 ? 1 : -1);           // 확대 상태의 가장자리
        else { tr.mode = 'swipe'; if (!beginSwipeDrag(tr)) tr.mode = 'pan'; }
      }
      if (!tr.captured) { try { stage.setPointerCapture(e.pointerId); tr.captured = true; } catch (err) {} }
    } else {
      const canPanY = stage.scrollHeight > stage.clientHeight + 1;
      tr.mode = (S.layout === 'scroll' || canPanY) ? 'pan' : 'none';
    }
  }
  if (tr.axis === 'v') {
    if (tr.mode === 'pan') { stage.scrollTop = tr.st - dy; e.preventDefault(); }
    return;
  }
  if (tr.mode === 'pan') {
    e.preventDefault();
    if (S.layout === 'scroll') { stage.scrollLeft = tr.sl - dx; stage.scrollTop = tr.st - dy; return; }
    const rawMax = Math.max(0, stage.scrollWidth - stage.clientWidth);
    const max = rawMax > OVERFLOW_EPS ? rawMax : 0;
    const want = tr.sl - dx;
    if (want >= 0 && want <= max) { stage.scrollLeft = want; return; }
    stage.scrollLeft = clamp(want, 0, max);
    const turn = want < 0 ? -1 : 1;             // 가장자리를 넘어 더 당기면 스와이프로 전환
    if (!openPopId && turnTarget(turn) >= 0) startEdgePull(tr, turn);
    return;
  }
  if (tr.mode === 'edge') {
    e.preventDefault();
    const rawMax = Math.max(0, stage.scrollWidth - stage.clientWidth);
    const max = rawMax > OVERFLOW_EPS ? rawMax : 0;
    const want = tr.sl - dx;
    const over = tr.turn < 0 ? Math.max(0, -want) : Math.max(0, want - max);
    tr.dragX = over;
    const pull = turnTarget(tr.turn) >= 0 ? tr.turn * Math.min(56, over * 0.36) : 0;
    if (tr.wrap) tr.wrap.style.transform = pull ? `translate3d(${pull}px,0,0)` : '';
    return;
  }
  if (tr.mode === 'swipe') { e.preventDefault(); applySwipeDrag(tr, dx); }
}
function finishSwipe(tr, e, cancelled) {
  const stage = $id('stage');
  if (!tr || tr.axis !== 'h') return;
  const xNow = e ? e.clientX : tr.x0 + tr.dragX;
  const vx = cancelled ? 0 : swipeVelocity(tr, xNow);
  const W = tr.W || stage.clientWidth;

  if (tr.mode === 'pan') {
    // v13: 전체 화면에서 확대된 악보 — 끝단에 닿지 않았어도 빠른 스와이프(플릭)면 쪽을 넘긴다
    if (S.uiHidden && !cancelled && S.layout !== 'scroll' && !openPopId) {
      const dx = (e ? e.clientX : xNow) - tr.x0;
      if (Math.abs(dx) >= FS_FLICK_PX && Math.abs(vx) >= FS_FLICK_VX && Math.sign(vx) === Math.sign(dx)) {
        const turn = dx < 0 ? 1 : -1;
        if (turnTarget(turn) >= 0) stepDir(turn);
      }
    }
    return;
  }

  if (tr.mode === 'edge') {
    const over = tr.dragX || 0;
    const turn = tr.turn;
    const target = turnTarget(turn);
    let commit = false;
    if (!cancelled && target >= 0) {
      const flick = Math.abs(vx) >= 0.45 && over >= 24 && Math.sign(vx) === -turn;
      commit = over >= SWIPE_EDGE_PX || flick;
    }
    if (tr.wrap) tr.wrap.style.transform = '';
    tr.wrap = null;
    if (commit) stepDir(turn);
    return;
  }
  if (tr.mode !== 'swipe') return;
  if (!tr.wrap) { removePeek(tr); stage.classList.remove('swiping'); return; }

  const raw = e ? e.clientX - tr.x0 : tr.dragX;
  const turn = tr.turn;
  const target = turnTarget(turn);
  const distTh = clamp(W * 0.18, 40, 110);
  const araw = Math.abs(raw);
  let commit = false;
  if (!cancelled && target >= 0) {
    const sign = raw < 0 ? -1 : 1;
    const flick = Math.abs(vx) >= 0.45 && araw >= 16 && Math.sign(vx) === sign;
    const reverse = araw < distTh && Math.abs(vx) >= 0.45 && Math.sign(vx) !== sign;
    commit = !reverse && (araw >= distTh || flick);
  }

  const wrap = tr.wrap, peek = tr.peek;
  const from = tr.dragX;
  const dur = commit ? 230 : 210;
  const ease = commit ? 'cubic-bezier(.22,.72,.24,1)' : 'cubic-bezier(.2,.85,.3,1)';
  const anims = [];
  if (wrap && wrap.animate) {
    const to = commit ? `translate3d(${-turn * W}px,0,0)` : 'translate3d(0,0,0)';
    anims.push(wrap.animate([{ transform: `translate3d(${from}px,0,0)` }, { transform: to }], { duration: dur, easing: ease, fill: 'forwards' }));
  }
  if (peek && peek.animate) {
    const to = commit ? 'translate3d(0,0,0)' : `translate3d(${turn * W}px,0,0)`;
    anims.push(peek.animate([{ transform: `translate3d(${from + turn * W}px,0,0)` }, { transform: to }], { duration: dur, easing: ease, fill: 'forwards' }));
  }
  let settled = false;
  const finish = () => {
    if (settled) return; settled = true;
    if (pendingSwipeFinish === finish) pendingSwipeFinish = null;
    for (const a of anims) { try { a.cancel(); } catch (err) {} }
    if (commit && peek) {
      // 다 들어온 다음 쪽을 다시 그리지 않고 그대로 실제 페이지로 승격
      S.idx = target; const tab = activeTab(); if (tab) { tab.page = target; saveTabsState(); }
      resetTempZoom(true);   // v16: 스와이프로 쪽을 넘기면 임시 확대도 저장 크기로 복귀
      S.turnDir = 0;
      S.layers = tr.peekLayers.slice(); tr.peekLayers = [];
      if (wrap && wrap.parentNode) wrap.remove();
      peek.classList.remove('swipe-peek');
      peek.style.transform = ''; peek.style.animation = ''; peek.style.willChange = '';
      tr.peek = null; tr.wrap = null;
      stage.classList.remove('swiping');
      updateChrome();
      prefetchAround();
    } else if (commit) {
      // 미리보기를 만들지 못한 예외: 일반 쪽 넘김으로 대체
      if (wrap) { wrap.style.transform = ''; wrap.classList.remove('swipe-cur'); wrap.style.animation = ''; }
      removePeek(tr); stage.classList.remove('swiping'); tr.wrap = null;
      S.turnDir = turn; setPage(target);
    } else {
      if (wrap) { wrap.style.transform = ''; wrap.classList.remove('swipe-cur'); wrap.style.animation = ''; }
      removePeek(tr);
      stage.classList.remove('swiping');
      tr.wrap = null;
    }
  };
  pendingSwipeFinish = finish;
  if (anims.length) {
    anims[anims.length - 1].finished.then(finish).catch(() => {});
    setTimeout(finish, dur + 260);
  } else finish();
}
function finishPendingSwipe() { if (pendingSwipeFinish) { const f = pendingSwipeFinish; pendingSwipeFinish = null; f(); } }
function abortSwipe(tr) {
  if (!tr) return;
  if (pendingSwipeFinish) { const f = pendingSwipeFinish; pendingSwipeFinish = null; try { f(); } catch (err) {} }
  if (tr.wrap) { tr.wrap.style.transform = ''; tr.wrap.classList.remove('swipe-cur'); tr.wrap.style.animation = ''; }
  removePeek(tr);
  $id('stage').classList.remove('swiping');
  tr.wrap = null;
}

async function placeStamp(layer, e) {
  const [x, y] = normalizedFromEvent(e, layer);
  const g = S.stampGlyph;
  const base = 0.018 + (S.size || 3.4) * 0.013;
  const size = g.length > 2 ? base * 0.62 : g.length === 2 ? base * 0.82 : base;
  const item = { type: 'stamp', glyph: g, x, y, size, color: S.color, alpha: S.alpha };
  await addHistoryAdd(layer, item); redrawInk(layer, (await getAnn(layer.scoreId, layer.page)).items);
}
async function placeText(layer, e) {
  const [x, y] = normalizedFromEvent(e, layer);
  const txt = await promptAsk('메모 입력', '악보에 넣을 짧은 글자', '');
  if (!txt || !txt.trim()) return;
  const item = { type: 'text', text: txt.trim().slice(0, 60), x, y, size: 0.034, color: S.color, alpha: S.alpha };
  await addHistoryAdd(layer, item); redrawInk(layer, (await getAnn(layer.scoreId, layer.page)).items);
}
function eraseAt(layer, cx, cy) {
  const ann = annCache.get(layer.scoreId + ':' + layer.page); if (!ann) return;
  const r = layer.holder.getBoundingClientRect(); const b = layer.box || FULL_BOX; const dx = b.x1 - b.x0, dy = b.y1 - b.y0;
  // 페이지 전체 기준 픽셀 좌표로 변환해야 필기 항목(페이지 정규화 좌표)과 맞는다
  const w = r.width / dx, h = r.height / dy;
  const px = (cx - r.left) + b.x0 * w, py = (cy - r.top) + b.y0 * h;
  const th = 14;
  for (let i = ann.items.length - 1; i >= 0; i--) {
    const it = ann.items[i];
    if (hitItem(it, px, py, w, h, th)) { eraseItemAt(layer, i); return; }
  }
}
function hitItem(it, px, py, w, h, th) {
  if (it.type === 'pen' || it.type === 'hi') {
    const pts = it.pts; const r = Math.max(th, (it.size * w * (it.type === 'hi' ? 2.4 : 2)) / 2);
    if (pts.length === 1) return Math.hypot(pts[0][0] * w - px, pts[0][1] * h - py) < r + 2;
    for (let i = 1; i < pts.length; i++) {
      const ax = pts[i - 1][0] * w, ay = pts[i - 1][1] * h, bx = pts[i][0] * w, by = pts[i][1] * h;
      if (distToSeg(px, py, ax, ay, bx, by) < r) return true;
    }
    return false;
  }
  if (it.type === 'stamp') { const s = it.size * w * 0.6; return Math.abs(it.x * w - px) < s && Math.abs(it.y * h - py) < s; }
  if (it.type === 'text') { const s = it.size * w; const tw = it.text.length * s * 0.62; return px > it.x * w - s && px < it.x * w + tw && Math.abs(py - it.y * h) < s * 0.8; }
  if (it.type === 'shape') { const s = Math.max(th, it.size * w * 3); return px > Math.min(it.x1, it.x2) * w - s && px < Math.max(it.x1, it.x2) * w + s && py > Math.min(it.y1, it.y2) * h - s && py < Math.max(it.y1, it.y2) * h + s; }
  return false;
}
function distToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay; const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/* ------------------------------ 실행 취소 / 재실행 ------------------------------ */
function updateUndoButtons() {
  const ent = currentEntry(); let canU = false, canR = false;
  if (ent) { const h = histCache.get(ent.score.id + ':' + ent.p); if (h) { canU = h.undo.length > 0; canR = h.redo.length > 0; } }
  $id('btnUndo').disabled = !canU; $id('btnRedo').disabled = !canR;
}
async function undo() {
  const ent = currentEntry(); if (!ent) return; const key = ent.score.id + ':' + ent.p;
  const ann = await getAnn(ent.score.id, ent.p); const h = hist(key); if (!h.undo.length) return;
  const act = h.undo.pop();
  if (act.type === 'add') { ann.items.splice(act.index, 1); h.redo.push(act); }
  else if (act.type === 'erase') { ann.items.splice(act.index, 0, act.item); h.redo.push(act); }
  else if (act.type === 'clear') { ann.items = act.items.slice(); h.redo.push(act); }
  saveAnn(key); const layer = layerByEntry(S.idx); if (layer) redrawInk(layer, ann.items); updateUndoButtons();
}
async function redo() {
  const ent = currentEntry(); if (!ent) return; const key = ent.score.id + ':' + ent.p;
  const ann = await getAnn(ent.score.id, ent.p); const h = hist(key); if (!h.redo.length) return;
  const act = h.redo.pop();
  if (act.type === 'add') { ann.items.splice(act.index, 0, act.item); h.undo.push(act); }
  else if (act.type === 'erase') { ann.items.splice(act.index, 1); h.undo.push(act); }
  else if (act.type === 'clear') { ann.items = []; h.undo.push(act); }
  saveAnn(key); const layer = layerByEntry(S.idx); if (layer) redrawInk(layer, ann.items); updateUndoButtons();
}
async function clearPage() {
  const ent = currentEntry(); if (!ent) return; const key = ent.score.id + ':' + ent.p;
  const ann = await getAnn(ent.score.id, ent.p); if (!ann.items.length) { toast('지울 필기가 없어요'); return; }
  const ok = await confirmAsk('이 쪽 비우기', '이 페이지의 필기·스탬프를 모두 지울까요? (되돌리기 가능)', '지우기'); if (!ok) return;
  const h = hist(key); h.undo.push({ type: 'clear', items: ann.items.slice() }); h.redo.length = 0;
  ann.items = []; saveAnn(key); const layer = layerByEntry(S.idx); if (layer) redrawInk(layer, []); updateUndoButtons();
}

/* ==========================================================================
   대화상자 (확인 · 입력)
   ========================================================================== */
let confirmResolve = null;
function confirmAsk(title, msg, okLabel = '확인') {
  return new Promise((res) => {
    $id('confirmTitle').textContent = title; $id('confirmMsg').textContent = msg;
    $id('confirmOk').textContent = okLabel; confirmResolve = res; openModal('modalConfirm');
  });
}
function settleConfirm(v) { const r = confirmResolve; confirmResolve = null; closeModal(); if (r) r(v); }

let promptResolve = null;
function promptAsk(title, placeholder = '', value = '') {
  return new Promise((res) => {
    $id('promptTitle').textContent = title; const inp = $id('promptInput');
    inp.value = value || ''; inp.placeholder = placeholder; promptResolve = res; openModal('modalPrompt');
    setTimeout(() => { try { inp.focus(); inp.select(); } catch (e) {} }, 60);
  });
}
function settlePrompt(ok) { const r = promptResolve; promptResolve = null; if (!ok) { closeModal(); if (r) r(null); return; } const v = $id('promptInput').value; closeModal(); if (r) r(v); }

/* ==========================================================================
   보관함 서랍
   ========================================================================== */
function openDrawer(tab) {
  if (tab) S.drawerTab = tab;
  S.drawerOpen = true;
  $id('drawerBackdrop').classList.remove('hidden');
  $id('drawer').classList.add('open');
  setDrawerTab(S.drawerTab);
}
function closeDrawer() {
  S.drawerOpen = false;
  $id('drawerBackdrop').classList.add('hidden');
  $id('drawer').classList.remove('open');
  hidePop();
}
function setDrawerTab(tab) {
  S.drawerTab = tab;
  $$('.drawer-seg .seg-btn').forEach((b) => b.classList.toggle('on', b.dataset.dtab === tab));
  $id('panelAll').classList.toggle('hidden', tab !== 'all');
  $id('panelLists').classList.toggle('hidden', tab !== 'lists');
  $id('panelDownload').classList.toggle('hidden', tab !== 'download');
  hidePop();
  if (tab === 'all') renderLibrary();
  else if (tab === 'lists') renderSetlists();
}

function allTags() {
  const set = new Set();
  for (const sc of S.scores) if (!sc.deletedAt) (sc.tags || []).forEach((t) => set.add(t));
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'ko'));
}
function filteredScores() {
  const q = S.lib.q.trim().toLowerCase();
  let list = S.scores.filter((sc) => !sc.deletedAt);
  if (S.lib.tag) list = list.filter((sc) => (sc.tags || []).includes(S.lib.tag) || sc.category === S.lib.tag);
  if (q) list = list.filter((sc) => [sc.title, sc.artist, sc.composer, sc.description, sc.instrument, sc.genre, ...(sc.tags || [])].join(' ').toLowerCase().includes(q));
  const sort = S.lib.sort;
  list.sort((a, b) => {
    if (sort === 'title') return (a.title || '').localeCompare(b.title || '', 'ko');
    if (sort === 'artist') return (a.artist || a.composer || '').localeCompare(b.artist || b.composer || '', 'ko') || (a.title || '').localeCompare(b.title || '', 'ko');
    return (b.lastOpenedAt || b.updatedAt || b.createdAt || 0) - (a.lastOpenedAt || a.updatedAt || a.createdAt || 0);
  });
  return list;
}

function renderLibrary() {
  const list = filteredScores();
  $id('recentCount').textContent = String(list.length);
  const grid = $id('scoreGrid'), listEl = $id('scoreList'), empty = $id('libEmpty');
  const isList = S.lib.view === 'list';
  grid.classList.toggle('hidden', isList); listEl.classList.toggle('hidden', !isList);
  grid.innerHTML = ''; listEl.innerHTML = '';
  $id('drawerScroll').classList.toggle('selecting', S.lib.selecting);
  $id('drawer').classList.toggle('selecting', S.lib.selecting);
  // 선택 모드 UI
  $id('selectTop').classList.toggle('hidden', !S.lib.selecting);
  $id('selectActions').classList.toggle('hidden', !S.lib.selecting);
  $id('allSubbar').classList.toggle('hidden', S.lib.selecting);
  $id('btnSelectMode').textContent = S.lib.selecting ? '완료' : '선택';
  // 태그 바
  $id('tagBar').classList.toggle('hidden', !S.lib.tagBar);
  if (S.lib.tagBar) {
    const tags = allTags(); const bar = $id('tagBar'); bar.innerHTML = '';
    const mk = (label, val) => { const b = document.createElement('button'); b.className = 'chip' + (S.lib.tag === val ? ' on' : ''); b.textContent = label; b.addEventListener('click', () => { S.lib.tag = val; renderLibrary(); }); bar.appendChild(b); };
    mk('전체', ''); tags.forEach((t) => mk('#' + t, t)); ['첼로', '플루트', '피아노', '기타'].forEach((c) => { if (!tags.includes(c)) mk(c, c); });
  }
  $id('searchInput').classList.toggle('hidden', !S.lib.searchOpen);
  $id('btnSearchToggle').classList.toggle('on', S.lib.searchOpen);
  empty.classList.toggle('hidden', list.length > 0);
  empty.innerHTML = S.scores.filter((s) => !s.deletedAt).length === 0 ? '악보가 없어요.<br>오른쪽 위 <b>다운로드</b>에서 무료 클래식 악보·파일·카메라·빈 오선지로 추가해 보세요.' : '조건에 맞는 악보가 없어요.';
  for (const sc of list) {
    const sel = S.lib.sel.has(sc.id);
    const title = esc(sc.title);
    const cover = coverHTML(sc);
    if (!isList) {
      const el = document.createElement('div'); el.className = 'citem' + (sel ? ' selected' : ''); el.dataset.id = sc.id;
      el.innerHTML = `<div class="c-title">${title}</div><div class="cover-wrap">${cover}<button class="c-check" title="선택"><svg class="ic"><use href="#i-check"/></svg></button></div>`;
      el.addEventListener('click', () => { if (S.lib.selecting) toggleSel(sc.id); else openScore(sc, 0); });
      grid.appendChild(el);
    } else {
      const el = document.createElement('div'); el.className = 'litem' + (sel ? ' selected' : ''); el.dataset.id = sc.id;
      const sub = [sc.artist || sc.composer, `${sc.pageCount}쪽`, sc.category].filter(Boolean).join(' · ');
      el.innerHTML = `${cover}<div class="li-main"><div class="li-t">${title}</div><div class="li-s">${esc(sub)}</div></div><button class="c-check"><svg class="ic"><use href="#i-check"/></svg></button>`;
      el.addEventListener('click', () => { if (S.lib.selecting) toggleSel(sc.id); else openScore(sc, 0); });
      listEl.appendChild(el);
    }
  }
  updateSelUI();
}
function toggleSel(id) { if (S.lib.sel.has(id)) S.lib.sel.delete(id); else S.lib.sel.add(id); renderLibrary(); }
function updateSelUI() {
  const vis = filteredScores(); const n = S.lib.sel.size;
  const allSel = vis.length > 0 && vis.every((s) => S.lib.sel.has(s.id));
  $id('btnSelAll').classList.toggle('on', allSel);
  const has = n > 0;
  $$('#selectActions [data-sact]').forEach((b) => { if (b.dataset.sact !== 'cancel') b.disabled = !has; });
}
function enterSelect() {
  S.lib.selecting = true; S.lib.sel.clear(); hidePop(); renderLibrary();
}
function exitSelect() {
  S.lib.selecting = false; S.lib.sel.clear(); renderLibrary();
}
async function selectionAction(act) {
  const ids = Array.from(S.lib.sel);
  const list = S.scores.filter((s) => ids.includes(s.id));
  if (act === 'cancel') { exitSelect(); return; }
  if (!list.length) { toast('먼저 악보를 선택하세요', 1400); return; }
  if (act === 'del') {
    const ok = await confirmAsk('삭제', `선택한 ${list.length}권의 악보를 휴지통으로 보낼까요?\n설정 > 휴지통에서 복원할 수 있어요.`, '휴지통으로'); if (!ok) return;
    for (const sc of list) { sc.deletedAt = Date.now(); await dbPut('scores', sc); await closeTabsOfScore(sc.id); }
    exitSelect(); await loadScores(); pruneTabs(); renderTabs(); if (!S.entries.length) renderStage(); toast(`${list.length}권을 휴지통으로 보냈어요`);
  } else if (act === 'edit') {
    openBulk('선택한 악보 편집', false);
  } else if (act === 'tag') {
    openBulk('선택한 악보에 태그 추가', true);
  } else if (act === 'list') {
    openSetPick();
  }
}

/* ---- 선택 편집 (분류·태그) ---- */
let bulkCatVal = '';
function openBulk(title, tagOnly) {
  $id('bulkTitle').textContent = title;
  bulkCatVal = '';
  $$('#bulkCat .chip').forEach((c) => c.classList.toggle('on', c.dataset.cat === ''));
  $id('bulkCat').classList.toggle('hidden', !!tagOnly);
  $id('bulkTags').value = '';
  openModal('modalBulk');
  setTimeout(() => { try { $id('bulkTags').focus(); } catch (e) {} }, 80);
}
async function applyBulk() {
  const ids = Array.from(S.lib.sel);
  const tags = $id('bulkTags').value.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean);
  let n = 0;
  for (const sc of S.scores) {
    if (!ids.includes(sc.id)) continue;
    sc.tags = sc.tags || [];
    if (bulkCatVal) sc.category = bulkCatVal;
    for (const t of tags) if (!sc.tags.includes(t)) sc.tags.push(t);
    sc.updatedAt = Date.now(); await dbPut('scores', sc); n++;
  }
  closeModal();
  if (S.lib.selecting) exitSelect(); else renderLibrary();
  toast(`${n}권을 수정했어요`);
}

/* ---- 곡목록(세트리스트) ---- */
function renderSetlists() {
  const q = S.lib.listQ.trim().toLowerCase();
  let list = S.setlists.filter((sl) => !q || sl.name.toLowerCase().includes(q));
  const key = S.lib.listSort;
  list = list.slice().sort((a, b) => {
    if (key === 'name') return a.name.localeCompare(b.name, 'ko');
    if (key === 'count') return (b.items.length) - (a.items.length);
    return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
  });
  $$('.sl-h').forEach((h) => h.classList.toggle('on', h.dataset.ssort === key));
  $id('btnSetlistEdit').textContent = S.lib.listEdit ? '완료' : '편집';
  const box = $id('setlistsList'); box.innerHTML = '';
  $id('setlistsEmpty').classList.toggle('hidden', S.setlists.length > 0);
  for (const sl of list) {
    const row = document.createElement('div'); row.className = 'sl-row'; row.dataset.id = sl.id;
    const d = sl.updatedAt || sl.createdAt;
    row.innerHTML = `<span class="sl-name">${esc(sl.name)}</span>${S.lib.listEdit ? '' : `<span class="sl-date">${fmtDateShort(d)}</span>`}<span class="sl-count">${sl.items.length}</span>${S.lib.listEdit ? '<button class="sl-del" title="삭제"><svg class="ic"><use href="#i-trash"/></svg></button>' : ''}`;
    row.addEventListener('click', async (e) => {
      if (e.target.closest('.sl-del')) {
        e.stopPropagation();
        const ok = await confirmAsk('곡목록 삭제', `「${sl.name}」 곡목록을 삭제할까요? (악보는 그대로 남아요)`, '삭제'); if (!ok) return;
        await dbDel('setlists', sl.id); S.setlists = S.setlists.filter((x) => x.id !== sl.id); pruneTabs(); renderSetlists(); renderTabs(); return;
      }
      if (S.lib.listEdit) { openSetlistModal(sl.id); return; }
      openSetlistModal(sl.id);
    });
    box.appendChild(row);
  }
}
let currentSetlistId = null;
function openSetlistModal(id) {
  const sl = S.setlists.find((s) => s.id === id); if (!sl) return;
  currentSetlistId = id;
  $id('setlistTitle').textContent = sl.name;
  renderSetlistItems();
  openModal('modalSetlist');
}
function renderSetlistItems() {
  const sl = S.setlists.find((s) => s.id === currentSetlistId); const box = $id('setlistItems'); box.innerHTML = '';
  if (!sl) return;
  if (sl.items.length === 0) { box.innerHTML = '<p class="hint">아직 악보가 없어요. 「＋ 악보 추가」로 악보를 넣어 보세요.</p>'; return; }
  sl.items.forEach((sid, i) => {
    const sc = S.scores.find((s) => s.id === sid);
    const row = document.createElement('div'); row.className = 'si';
    row.innerHTML = `<span class="num">${i + 1}</span><span class="nm">${esc(sc ? sc.title : '(삭제된 악보)')}</span>${sc ? `<span class="pg">${sc.pageCount}쪽</span>` : ''}
      <button data-a="up" title="위로">↑</button><button data-a="down" title="아래로">↓</button><button data-a="rm" title="빼기">✕</button>`;
    row.querySelectorAll('button').forEach((b) => b.addEventListener('click', async () => {
      const a = b.dataset.a;
      if (a === 'up' && i > 0) [sl.items[i - 1], sl.items[i]] = [sl.items[i], sl.items[i - 1]];
      if (a === 'down' && i < sl.items.length - 1) [sl.items[i + 1], sl.items[i]] = [sl.items[i], sl.items[i + 1]];
      if (a === 'rm') sl.items.splice(i, 1);
      sl.updatedAt = Date.now();
      await dbPut('setlists', sl); renderSetlistItems(); if (S.drawerOpen) renderSetlists();
    }));
    box.appendChild(row);
  });
}
function openPickScoreForSetlist() {
  const sl = S.setlists.find((s) => s.id === currentSetlistId); if (!sl) return;
  $id('pickScoreTitle').textContent = `「${sl.name}」에 악보 추가`;
  const box = $id('pickScoreList'); box.innerHTML = '';
  const list = S.scores.filter((s) => !s.deletedAt);
  if (!list.length) box.innerHTML = '<p class="hint">추가할 악보가 없어요.</p>';
  for (const sc of list) {
    const inList = sl.items.includes(sc.id);
    const b = document.createElement('button'); b.className = 'pick-item';
    b.innerHTML = `${coverHTML(sc)}<b>${esc(sc.title)}</b><span>${inList ? '넣음 ✓' : '＋'}</span>`;
    b.addEventListener('click', async () => {
      if (inList) { toast('이미 들어 있어요'); return; }
      sl.items.push(sc.id); sl.updatedAt = Date.now(); await dbPut('setlists', sl);
      b.querySelector('span').textContent = '넣음 ✓'; toast(`「${sl.name}」에 추가했어요`);
    });
    box.appendChild(b);
  }
  openModal('modalPickScore');
}

/* ---- 선택 악보를 곡목록에 넣기 ---- */
function openSetPick() {
  const box = $id('setPickList'); box.innerHTML = '';
  if (!S.setlists.length) box.innerHTML = '<p class="hint">아직 곡목록이 없어요. 아래에서 새 곡목록을 만들어 보세요.</p>';
  for (const sl of S.setlists) {
    const b = document.createElement('button'); b.className = 'pick-item';
    b.innerHTML = `<b>${esc(sl.name)}</b><span>${sl.items.length}곡</span>`;
    b.addEventListener('click', async () => {
      const ids = Array.from(S.lib.sel); let added = 0;
      for (const id of ids) if (!sl.items.includes(id)) { sl.items.push(id); added++; }
      sl.updatedAt = Date.now(); await dbPut('setlists', sl);
      closeModal(); exitSelect(); toast(`「${sl.name}」에 ${added}권을 넣었어요`);
    });
    box.appendChild(b);
  }
  $id('newSetName').value = '';
  openModal('modalSetPick');
}
async function createNewSetFromSel() {
  const name = $id('newSetName').value.trim() || `곡목록 ${S.setlists.length + 1}`;
  const sl = { id: uid(), name, items: Array.from(S.lib.sel), createdAt: Date.now(), updatedAt: Date.now() };
  await dbPut('setlists', sl); S.setlists.push(sl);
  closeModal(); exitSelect(); toast(`곡목록 「${name}」을 만들었어요`);
}
async function createNewSetlist() {
  const name = await promptAsk('새 곡목록', '곡목록 이름', `곡목록 ${S.setlists.length + 1}`);
  if (!name || !name.trim()) return;
  const sl = { id: uid(), name: name.trim(), items: [], createdAt: Date.now(), updatedAt: Date.now() };
  await dbPut('setlists', sl); S.setlists.push(sl); renderSetlists(); openSetlistModal(sl.id);
}

/* ---- 정렬 · 보기 모드 팝오버 ---- */
function syncSortPop() {
  $$('#popSort .sort-opt').forEach((b) => {
    if (b.dataset.sort) b.classList.toggle('on', b.dataset.sort === S.lib.sort);
    if (b.dataset.vm) b.classList.toggle('on', b.dataset.vm === S.lib.view);
  });
}
function toggleSortPop() {
  const pop = $id('popSort');
  if (!pop.classList.contains('hidden')) { pop.classList.add('hidden'); return; }
  hidePop(); syncSortPop();
  pop.classList.remove('hidden');
  const anchor = $id('btnSortMore').getBoundingClientRect();
  const w = pop.offsetWidth, h = pop.offsetHeight;
  let left = anchor.right - w; left = clamp(left, 8, window.innerWidth - w - 8);
  let top = anchor.bottom + 10; if (top + h > window.innerHeight - 8) top = Math.max(8, anchor.top - h - 10);
  pop.style.left = left + 'px'; pop.style.top = top + 'px';
}

/* ---- 빈 오선지 만들기 ---- */
async function createBlankStaff(pages = 2) {
  toast('빈 오선지를 만드는 중…', 2500);
  try {
    const W = 1240, H = 1754; const dims = []; let thumb = null; const blobs = [];
    for (let pg = 0; pg < pages; pg++) {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
      const left = 70, right = W - 70, top = 126, bottom = H - 120;
      const staves = 12; const gap = (bottom - top) / staves;
      ctx.strokeStyle = '#3A3D38'; ctx.fillStyle = '#3A3D38';
      for (let s = 0; s < staves; s++) {
        const y0 = top + s * gap + 14;
        ctx.lineWidth = 1.8;
        for (let l = 0; l < 5; l++) { ctx.beginPath(); ctx.moveTo(left, y0 + l * 13); ctx.lineTo(right, y0 + l * 13); ctx.stroke(); }
        ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(left, y0); ctx.lineTo(left, y0 + 52); ctx.moveTo(right, y0); ctx.lineTo(right, y0 + 52); ctx.stroke();
        // bar lines: 4 bars per staff
        ctx.lineWidth = 1.4;
        for (let b = 1; b < 4; b++) { const x = left + (right - left) * b / 4; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y0 + 52); ctx.stroke(); }
      }
      ctx.font = '600 24px Georgia, serif'; ctx.fillStyle = '#9AA192'; ctx.textAlign = 'center';
      ctx.fillText(`빈 오선지 · ${pg + 1}`, W / 2, H - 60);
      const blob = await canvasToBlob(c, 'image/png');
      blobs.push(blob); dims.push({ w: W, h: H });
      if (pg === 0) thumb = await makeThumbFromCanvas(c);
    }
    const score = {
      id: uid(), title: `빈 오선지 ${new Date().getMonth() + 1}월 ${new Date().getDate()}일`, category: '기타', kind: 'image', pageCount: pages, pageDims: dims,
      thumb, bookmarks: [], tags: ['오선지'], coverStyle: 'cream', createdAt: Date.now(), updatedAt: Date.now(), lastOpenedAt: Date.now(), sizeBytes: blobs.reduce((a, b) => a + b.size, 0),
    };
    await dbPut('scores', score);
    for (let i = 0; i < pages; i++) await dbPut('files', { key: score.id + ':' + i, scoreId: score.id, idx: i, blob: blobs[i] });
    await loadScores(); renderLibrary();
    await openScore(score, 0);
    toast('빈 오선지를 만들었어요. 필기모드로 바로 쓸 수 있어요');
  } catch (e) { console.error(e); toast('빈 오선지를 만들지 못했어요: ' + (e.message || e)); }
}
async function importCamera(files) { await prepareCameraFiles(files); }

/* ==========================================================================
   팝오버 (뷰어)
   ========================================================================== */
let openPopId = null, openPopAnchor = null, openPopOpts = null;
function hidePop() {
  if (openPopId) { const el = $id(openPopId); if (el) el.classList.add('hidden'); openPopId = null; }
  openPopAnchor = null; openPopOpts = null;
  $$('.btool.on').forEach((b) => b.classList.remove('on'));
  $id('inkColorBtn')?.classList.remove('on');
  $id('edgeMetro')?.classList.remove('on');
  $id('btnGesture')?.classList.remove('on');
  $id('gestureZones')?.classList.add('hidden');
}
/* 열려 있는 팝오버를 현재 크기에 맞춰 다시 배치 (내용이 늘어나도 화면 밖으로 넘치지 않게) */
function layoutPop() {
  if (!openPopId || !openPopAnchor) return;
  const el = $id(openPopId); if (!el) return;
  if (openPopId === 'popAdjust') {
    // v13 슬림 미니 바: 하단 바 바로 위(전체 화면이면 화면 맨 아래)에 가운데 정렬로 낮게 붙인다
    const w = el.offsetWidth, h = el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    const bb = $id('bottomBar').getBoundingClientRect();
    const dockBottom = (S.uiHidden || !bb.height || bb.bottom <= 0) ? vh : bb.top;
    el.style.left = Math.max(6, Math.round((vw - w) / 2)) + 'px';
    el.style.top = Math.max(6, Math.round(dockBottom - h - (S.uiHidden ? 10 : 8))) + 'px';
    el.classList.add('dock-bottom'); el.classList.remove('arrow-top');
    return;
  }
  el.classList.remove('dock-bottom');
  const r = openPopAnchor.getBoundingClientRect();
  const w = el.offsetWidth, h = el.offsetHeight; const vw = window.innerWidth, vh = window.innerHeight;
  let left = r.left + r.width / 2 - w / 2;
  left = clamp(left, 8, Math.max(8, vw - w - 8));
  let top = r.top - h - 14;
  let arrowTop = false;
  if (top < 8) { top = Math.min(vh - h - 8, r.bottom + 12); arrowTop = true; }
  top = Math.max(8, top);
  el.style.left = left + 'px'; el.style.top = top + 'px';
  const ax = clamp(r.left + r.width / 2 - left, 18, w - 18);
  el.style.setProperty('--arrow-x', ax + 'px');
  el.classList.toggle('arrow-top', arrowTop);
}
function showPop(id, anchor, opts = {}) {
  if (openPopId === id) { hidePop(); return; }
  hidePop();
  const el = $id(id); el.classList.remove('hidden'); el.classList.remove('arrow-top');
  openPopId = id; openPopAnchor = anchor; openPopOpts = opts;
  layoutPop();
  if (opts.markOn) anchor.classList.add('on');
}

/* ---- 즐겨찾기 ---- */
function renderFavList() {
  const ent = currentEntry(); const box = $id('favList'); box.innerHTML = '';
  if (!ent) { box.innerHTML = '<div class="fav-empty">열린 악보가 없어요.</div>'; return; }
  const sc = ent.score; const bm = (sc.bookmarks || []).slice().sort((a, b) => a - b);
  if (!bmsUnused()) return;
  function bmsUnused() {
    if (!bm.length) { box.innerHTML = '<div class="fav-empty">즐겨찾기한 쪽이 없어요.<br>오른쪽 위 <b>＋</b>를 눌러 지금 쪽을 추가해 보세요.</div>'; return false; }
    return true;
  }
  bm.forEach((p) => {
    const row = document.createElement('div'); row.className = 'fav-item';
    row.innerHTML = `<span class="fi-n">${p + 1}쪽</span><span class="fi-t">${esc(sc.title)}</span><button class="fi-x" title="즐겨찾기에서 빼기"><svg class="ic"><use href="#i-x"/></svg></button>`;
    row.addEventListener('click', (e) => {
      if (e.target.closest('.fi-x')) {
        e.stopPropagation(); sc.bookmarks = (sc.bookmarks || []).filter((x) => x !== p); dbPut('scores', sc); renderFavList(); toast(`${p + 1}쪽 즐겨찾기를 뺐어요`, 1200); return;
      }
      const idx = S.entries.findIndex((en) => en.score.id === sc.id && en.p === p);
      hidePop(); if (idx >= 0) jumpPage(idx);
    });
    box.appendChild(row);
  });
}
async function favAddCurrent() {
  const ent = currentEntry(); if (!ent) return; const sc = ent.score;
  sc.bookmarks = sc.bookmarks || [];
  if (sc.bookmarks.includes(ent.p)) { toast('이미 즐겨찾기한 쪽이에요', 1300); return; }
  sc.bookmarks.push(ent.p); await dbPut('scores', sc); renderFavList(); toast(`${ent.p + 1}쪽을 즐겨찾기에 추가했어요 ★`, 1400);
}

/* ---- 페이지 팝오버 ---- */
let popPageBuilt = false;
function buildPgThumbs() {
  popPageBuilt = true;
  const grid = $id('pgThumbGrid'); grid.innerHTML = '';
  for (let i = 0; i < S.entries.length; i++) {
    const e = S.entries[i];
    const d = document.createElement('div'); d.className = 'th' + (i === S.idx ? ' on' : '');
    d.innerHTML = `<img alt=""><span class="n">${i + 1}</span>${(e.score.bookmarks || []).includes(e.p) ? '<span class="st">★</span>' : ''}`;
    d.addEventListener('click', () => { hidePop(); jumpPage(i); });
    grid.appendChild(d);
    pageThumb(e.score, e.p).then((u) => { d.querySelector('img').src = u; }).catch(() => {});
  }
}
const thumbCache = new Map();
async function pageThumb(score, p) {
  const k = score.id + ':' + p; if (thumbCache.has(k)) return thumbCache.get(k);
  const c = document.createElement('canvas'); await renderPageCanvas(score, p, c, 420);
  const url = c.toDataURL('image/jpeg', 0.66); thumbCache.set(k, url); return url;
}
function setPageSeg(pg) {
  $$('#pageSeg .seg-btn').forEach((b) => b.classList.toggle('on', b.dataset.pg === pg));
  $id('pgNavPane').classList.toggle('hidden', pg !== 'nav');
  $id('pgOrderPane').classList.toggle('hidden', pg !== 'order');
  $id('pgBookPane').classList.toggle('hidden', pg !== 'book');
  if (pg === 'order') buildPgThumbs();
  else if (pg === 'book') buildBookPane();
  layoutPop();
  requestAnimationFrame(layoutPop);
}

/* ---- 페이지 팝오버: 책갈피 탭 ---- */
function buildBookPane() {
  const head = $id('pgBookHead'), list = $id('pgBookList');
  if (!head || !list) return;
  const ent = currentEntry();
  if (!ent) { head.innerHTML = ''; list.innerHTML = '<div class="fav-empty">열린 악보가 없어요.</div>'; return; }
  const sc = ent.score; const bm = (sc.bookmarks || []).slice().sort((a, b) => a - b);
  const has = bm.includes(ent.p);
  head.innerHTML = `<button id="pgBookToggle" class="pill-btn${has ? ' on' : ''}">${has ? '★ 현재 쪽 (' + (ent.p + 1) + '쪽) 책갈피 빼기' : '☆ 현재 쪽 (' + (ent.p + 1) + '쪽) 책갈피 추가'}</button>`;
  $id('pgBookToggle').addEventListener('click', async () => {
    sc.bookmarks = sc.bookmarks || [];
    if (sc.bookmarks.includes(ent.p)) sc.bookmarks = sc.bookmarks.filter((x) => x !== ent.p);
    else sc.bookmarks.push(ent.p);
    sc.bookmarks.sort((a, b) => a - b);
    sc.updatedAt = Date.now();
    try { await dbPut('scores', sc); } catch (e) {}
    buildBookPane();
    toast(sc.bookmarks.includes(ent.p) ? `${ent.p + 1}쪽을 책갈피했어요 ★` : `${ent.p + 1}쪽 책갈피를 뺐어요`, 1200);
  });
  if (!bm.length) { list.innerHTML = '<div class="fav-empty">책갈피한 쪽이 없어요.<br>위 버튼을 눌러 지금 쪽을 책갈피해 보세요.</div>'; return; }
  list.innerHTML = '';
  bm.forEach((p) => {
    const row = document.createElement('button'); row.type = 'button'; row.className = 'book-item' + (p === ent.p ? ' on' : '');
    row.innerHTML = `<span class="bi-n">${p + 1}쪽</span><span class="bi-t">${esc(sc.title)}</span>`;
    row.addEventListener('click', () => {
      const idx = S.entries.findIndex((en) => en.score.id === sc.id && en.p === p);
      if (idx >= 0) { jumpPage(idx); buildBookPane(); }
    });
    list.appendChild(row);
  });
}

/* ---- 색상 피커 ---- */
const CP = { h: 6, s: 0.78, v: 0.76, a: 1 };
function hsvToRgb(h, s, v) {
  h = ((h % 360) + 360) % 360; const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
const rgb2hex = (r, g, b) => '#' + [r, g, b].map((x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0')).join('');
function hexToRgb(hex) {
  let h = String(hex || '#000000').replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function hexToHsv(hex) {
  const [r, g, b] = hexToRgb(hex).map((x) => x / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0; if (d) { if (mx === r) h = 60 * (((g - b) / d) % 6); else if (mx === g) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g) / d + 4); }
  if (h < 0) h += 360; return { h, s: mx ? d / mx : 0, v: mx };
}
function cpColor() { const [r, g, b] = hsvToRgb(CP.h, CP.s, CP.v); return { hex: rgb2hex(r, g, b), rgb: [r, g, b] }; }
function cpApply() {
  const c = cpColor(); S.color = c.hex; S.alpha = CP.a; updateSwatches(); drawCP();
}
function drawChecker(ctx, W, H, size = 4) {
  for (let y = 0; y < H; y += size) for (let x = 0; x < W; x += size) { ctx.fillStyle = ((x / size + y / size) % 2 === 0) ? '#D8D2C4' : '#F7F3EA'; ctx.fillRect(x, y, size, size); }
}
function drawCP() {
  const sv = $id('cpSV'), hue = $id('cpHue'), al = $id('cpAlpha');
  if (!sv) return;
  const c = sv.getContext('2d'); const W = sv.width, H = sv.height;
  const [hr, hg, hb] = hsvToRgb(CP.h, 1, 1);
  const gx = c.createLinearGradient(0, 0, W, 0); gx.addColorStop(0, '#fff'); gx.addColorStop(1, `rgb(${hr},${hg},${hb})`);
  c.fillStyle = gx; c.fillRect(0, 0, W, H);
  const gy = c.createLinearGradient(0, 0, 0, H); gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(1, 'rgba(0,0,0,1)');
  c.fillStyle = gy; c.fillRect(0, 0, W, H);
  const mx = CP.s * W, my = (1 - CP.v) * H;
  c.lineWidth = 2; c.strokeStyle = '#fff'; c.beginPath(); c.arc(mx, my, 6, 0, Math.PI * 2); c.stroke();
  c.lineWidth = 1; c.strokeStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.arc(mx, my, 7.5, 0, Math.PI * 2); c.stroke();

  const hc = hue.getContext('2d'); const HW = hue.width, HH = hue.height;
  const hg2 = hc.createLinearGradient(0, 0, HW, 0);
  for (let i = 0; i <= 6; i++) { const [r, g, b] = hsvToRgb(i * 60, 1, 1); hg2.addColorStop(i / 6, `rgb(${r},${g},${b})`); }
  hc.fillStyle = hg2; hc.fillRect(0, 0, HW, HH);
  const hx = CP.h / 360 * HW;
  hc.fillStyle = '#fff'; hc.fillRect(hx - 2, 0, 4, HH); hc.fillStyle = 'rgba(0,0,0,.6)'; hc.fillRect(hx - 1, 0, 2, HH);

  const ac = al.getContext('2d'); const AW = al.width, AH = al.height;
  drawChecker(ac, AW, AH, 4);
  const { rgb } = cpColor();
  const ag = ac.createLinearGradient(0, 0, AW, 0);
  ag.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`); ag.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},1)`);
  ac.fillStyle = ag; ac.fillRect(0, 0, AW, AH);
  const ax = CP.a * AW;
  ac.fillStyle = '#fff'; ac.fillRect(ax - 2, 0, 4, AH); ac.fillStyle = 'rgba(0,0,0,.6)'; ac.fillRect(ax - 1, 0, 2, AH);

  const { hex } = cpColor();
  const dot = $id('cpDot'); dot.style.background = hex; dot.style.opacity = String(clamp(CP.a, 0.05, 1));
}
function buildColorPicker() {
  const wbox = $id('cpWidths'); wbox.innerHTML = '';
  SIZES.forEach((sz, i) => {
    const b = document.createElement('button'); b.className = 'cp-w'; b.dataset.i = String(i); b.title = `굵기 ${i + 1}`;
    const sw = 1.2 + i * 1.25;
    b.innerHTML = `<svg viewBox="0 0 44 26"><path d="M5 19 C 13 3, 19 3, 26 13 S 36 24, 40 10" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round"/></svg>`;
    b.addEventListener('click', () => { S.size = sz; syncInkTools(); drawCP(); });
    wbox.appendChild(b);
  });
  const pbox = $id('cpPresets'); pbox.innerHTML = '';
  COLORS.forEach((hex) => {
    const b = document.createElement('button'); b.dataset.hex = hex; b.style.background = hex; b.title = hex;
    b.addEventListener('click', () => { const hv = hexToHsv(hex); CP.h = hv.h; CP.s = hv.s; CP.v = hv.v; CP.a = 1; cpApply(); });
    pbox.appendChild(b);
  });
  // SV square
  const sv = $id('cpSV'); let svDown = false;
  const svPick = (e) => { const r = sv.getBoundingClientRect(); CP.s = clamp((e.clientX - r.left) / r.width, 0, 1); CP.v = clamp(1 - (e.clientY - r.top) / r.height, 0, 1); cpApply(); };
  sv.addEventListener('pointerdown', (e) => { svDown = true; try { sv.setPointerCapture(e.pointerId); } catch (err) {} svPick(e); e.preventDefault(); });
  sv.addEventListener('pointermove', (e) => { if (svDown) svPick(e); });
  sv.addEventListener('pointerup', () => { svDown = false; });
  sv.addEventListener('pointercancel', () => { svDown = false; });
  // hue strip
  const hue = $id('cpHue'); let hueDown = false;
  const huePick = (e) => { const r = hue.getBoundingClientRect(); CP.h = clamp((e.clientX - r.left) / r.width, 0, 1) * 360; cpApply(); };
  hue.addEventListener('pointerdown', (e) => { hueDown = true; try { hue.setPointerCapture(e.pointerId); } catch (err) {} huePick(e); e.preventDefault(); });
  hue.addEventListener('pointermove', (e) => { if (hueDown) huePick(e); });
  hue.addEventListener('pointerup', () => { hueDown = false; });
  hue.addEventListener('pointercancel', () => { hueDown = false; });
  // alpha strip
  const al = $id('cpAlpha'); let alDown = false;
  const alPick = (e) => { const r = al.getBoundingClientRect(); CP.a = clamp((e.clientX - r.left) / r.width, 0, 1); cpApply(); };
  al.addEventListener('pointerdown', (e) => { alDown = true; try { al.setPointerCapture(e.pointerId); } catch (err) {} alPick(e); e.preventDefault(); });
  al.addEventListener('pointermove', (e) => { if (alDown) alPick(e); });
  al.addEventListener('pointerup', () => { alDown = false; });
  al.addEventListener('pointercancel', () => { alDown = false; });
  const hv = hexToHsv(S.color); CP.h = hv.h; CP.s = hv.s; CP.v = hv.v; CP.a = S.alpha;
  drawCP();
}

/* ---- 필기모드 ---- */
function setInkMode(on) {
  if (S.inkMode === on) return;
  S.inkMode = on;
  resetTempZoom(true);   // v16: 필기모드를 들고 나면 임시 확대는 항상 1.0× 로 복귀
  $id('viewer').classList.remove('inkbar-mini');
  if (on) { if (!['pen', 'hi', 'stamp', 'text', 'shape', 'eraser'].includes(S.tool)) S.tool = 'pen'; }
  $id('bottomBar').classList.toggle('hidden', on);
  $id('inkBar').classList.toggle('hidden', !on);
  $id('viewer').classList.toggle('ink-on', on);   // v13: 전체 화면에서도 슬림 필기바를 띄운 채 필기
  buildInkTray(null);
  if (!on) { hidePop(); }
  // 좌우 < > 화살표는 악보를 가리므로 필기 모드에서도 띄우지 않는다
  $id('edgePrev').classList.add('hidden');
  $id('edgeNext').classList.add('hidden');
  $id('btnUndo').disabled = !on;
  syncInkTools();
  metrics();
  if (S.layout === 'scroll') { /* keep scroll position */ }
  renderStage();
}
function syncInkTools() {
  $$('#inkBar .itool[data-ink]').forEach((b) => b.classList.toggle('on', b.dataset.ink === S.tool));
  $$('#inkBar .iq').forEach((b) => {
    const isHi = b.dataset.quick === 'hi';
    const on = S.tool === (isHi ? 'hi' : 'pen') && String(S.color).toLowerCase() === String(b.dataset.color).toLowerCase();
    b.classList.toggle('on', on);
  });
  const quickOn = $$('#inkBar .iq').some((b) => b.classList.contains('on'));
  $id('inkColorBtn').classList.toggle('on', (S.tool === 'pen' || S.tool === 'hi') && !quickOn);
  $id('cpHi').classList.toggle('on', S.tool === 'hi');
  updateSwatches();
  $$('#cpWidths .cp-w').forEach((b, i) => b.classList.toggle('on', Math.abs(SIZES[i] - S.size) < 0.01));
  const btns = $$('#cpPresets button'); const hv = hexToHsv(S.color);
  btns.forEach((b) => b.classList.toggle('on', Math.abs(hexToHsv(b.dataset.hex).h - hv.h) < 2 && b.dataset.hex.toLowerCase() === S.color.toLowerCase()));
  const ts = $id('traySize'); if (ts) ts.value = String(S.size);
  const tsv = $id('traySizeVal'); if (tsv) tsv.textContent = S.size.toFixed(1);
  $$('#trayColors .tdot').forEach((d) => d.classList.toggle('on', String(d.dataset.color).toLowerCase() === String(S.color).toLowerCase()));
  $id('stage').style.cursor = (S.inkMode && S.tool !== 'none' && S.tool !== 'eraser') ? 'crosshair' : 'default';
  updateUndoButtons();
}
function updateSwatches() {
  const c = S.color; const a = S.alpha == null ? 1 : S.alpha;
  const dot = $id('inkSwatchDot');
  if (dot) { dot.style.background = c; dot.style.opacity = String(clamp(a, 0.15, 1)); const d = clamp(7 + (S.size - 1.6) * 1.6, 7, 18); dot.style.width = d + 'px'; dot.style.height = d + 'px'; }
  const cpd = $id('cpDot'); if (cpd) { cpd.style.background = c; cpd.style.opacity = String(clamp(a, 0.15, 1)); }
}
function buildInkTray(kind) {
  const tray = $id('inkTray'); tray.innerHTML = '';
  if (!kind) { tray.classList.add('hidden'); tray.dataset.kind = ''; return; }
  if (openPopId) hidePop();
  tray.dataset.kind = kind;
  tray.classList.remove('hidden');
  const body = document.createElement('div'); body.className = 'tray-body';
  if (kind === 'stamp') {
    STAMP_GROUPS.forEach((grp) => {
      const row = document.createElement('div'); row.className = 'tray-row';
      const lab = document.createElement('span'); lab.className = 'tray-label'; lab.textContent = grp.label;
      const cells = document.createElement('div'); cells.className = 'tray-cells';
      grp.items.forEach(([g, label]) => {
        const b = document.createElement('button'); b.type = 'button'; b.title = label; b.dataset.glyph = g;
        b.className = 'tb' + (g.length > 2 ? ' txt long' : g.length === 2 ? ' txt' : '');
        b.textContent = g;
        if (S.tool === 'stamp' && S.stampGlyph === g) b.classList.add('on');
        b.addEventListener('click', () => { S.tool = 'stamp'; S.stampGlyph = g; buildInkTray(null); syncInkTools(); toast(`「${g}」 기호 선택 — 악보를 탭해 찍으세요`, 1100); });
        cells.appendChild(b);
      });
      row.append(lab, cells); body.appendChild(row);
    });
  } else if (kind === 'shape') {
    const row = document.createElement('div'); row.className = 'tray-row';
    const lab = document.createElement('span'); lab.className = 'tray-label'; lab.textContent = '도형';
    const cells = document.createElement('div'); cells.className = 'tray-cells';
    SHAPES.forEach(([sh, label, path]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tb shp'; b.title = label; b.dataset.shape = sh;
      const nm = label.replace(/ [<>]$/, '');
      b.innerHTML = `<svg class="ic" viewBox="0 0 24 24"><path d="${path}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${esc(nm)}</span>`;
      if (S.tool === 'shape' && S.shape === sh) b.classList.add('on');
      b.addEventListener('click', () => { S.tool = 'shape'; S.shape = sh; buildInkTray(null); syncInkTools(); toast(`「${nm}」 선택 — 악보를 드래그해 그리세요`, 1100); });
      cells.appendChild(b);
    });
    row.append(lab, cells); body.appendChild(row);
  }
  tray.appendChild(body);
  const foot = document.createElement('div'); foot.className = 'tray-foot';
  const colors = document.createElement('div'); colors.className = 'tray-colors'; colors.id = 'trayColors';
  TRAY_COLORS.forEach((hex) => {
    const d = document.createElement('button'); d.type = 'button'; d.className = 'tdot'; d.dataset.color = hex; d.style.background = hex; d.title = hex;
    d.addEventListener('click', () => { S.color = hex; const hv = hexToHsv(hex); CP.h = hv.h; CP.s = hv.s; CP.v = hv.v; CP.a = 1; S.alpha = 1; syncInkTools(); drawCP(); });
    colors.appendChild(d);
  });
  const sz = document.createElement('div'); sz.className = 'tray-size';
  sz.innerHTML = `<span class="lbl">크기</span><input id="traySize" type="range" min="1.6" max="8" step="0.2" value="${S.size}"><span class="lbl" id="traySizeVal" style="min-width:28px;text-align:right"></span>`;
  foot.append(colors, sz);
  tray.appendChild(foot);
  const ts = $id('traySize');
  if (ts) ts.addEventListener('input', (e) => { S.size = parseFloat(e.target.value) || 3.4; syncInkTools(); });
  syncInkTools();
}

/* ==========================================================================
   연습 도구 — 오디오 · 메트로놈 · 튜너 · 타이머 · 녹음 · 건반
   ========================================================================== */
let audioCtx = null;
let audioUnlocked = false;
function ac() {
  if (!audioCtx) { const C = window.AudioContext || window.webkitAudioContext; audioCtx = new C(); }
  if (audioCtx.state !== 'running') { try { audioCtx.resume(); } catch (e) {} }
  return audioCtx;
}
function unlockAudio() {
  try {
    const ctx = ac();
    if (!audioUnlocked) {
      const b = ctx.createBuffer(1, 1, 22050); const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0);
      audioUnlocked = true;
    }
    if (ctx.state !== 'running') ctx.resume();
  } catch (e) {}
}
['pointerdown', 'touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, function once() {
  unlockAudio(); window.removeEventListener(ev, once);
}, { passive: true, capture: true }));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && audioCtx && audioCtx.state !== 'running') { try { audioCtx.resume(); } catch (e) {} } });

const metro = { playing: false, bpm: 80, beats: 4, vol: 0.6, timer: null, nextTime: 0, beatIdx: 0, taps: [] };
function metroClick(t, accent) {
  const ctx = ac(); const o = ctx.createOscillator(); const g = ctx.createGain();
  o.frequency.value = accent ? 1568 : 1046; o.type = 'square';
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, (accent ? 0.85 : 0.5) * metro.vol), t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
  o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.07);
}
function metroTick() {
  const ctx = ac();
  while (metro.nextTime < ctx.currentTime + 0.14) {
    const beat = metro.beatIdx % metro.beats;
    metroClick(metro.nextTime, beat === 0 || (metro.beats === 6 && beat === 3));
    metro.nextTime += 60 / metro.bpm; metro.beatIdx++;
  }
}
function metroStart() {
  if (metro.playing) return; unlockAudio(); metro.playing = true; metro.beatIdx = 0; metro.nextTime = ac().currentTime + 0.08;
  metro.timer = setInterval(metroTick, 25); metroTick();
  syncMetroUI();
}
function metroStop() {
  if (!metro.playing) return; metro.playing = false; clearInterval(metro.timer); metro.timer = null;
  syncMetroUI();
}
function setBpm(v) { metro.bpm = clamp(Math.round(v), 30, 220); syncMetroUI(); }
function syncMetroUI() {
  const t1 = $id('metroToggle'), t2 = $id('miniPlay');
  if (t1) { t1.textContent = metro.playing ? '■ 정지' : '▶ 시작'; t1.classList.toggle('primary', !metro.playing); }
  if (t2) { t2.textContent = metro.playing ? '■ 정지' : '▶ 시작'; t2.classList.toggle('primary', !metro.playing); }
  $id('bpmVal').textContent = String(metro.bpm); $id('miniBpmVal').textContent = String(metro.bpm);
  $id('bpmSlider').value = String(metro.bpm); $id('miniBpmSlider').value = String(metro.bpm);
  $id('beatSel').value = String(metro.beats); $id('miniBeat').value = String(metro.beats);
  $id('metroVol').value = String(Math.round(metro.vol * 100)); $id('miniVol').value = String(Math.round(metro.vol * 100));
}
function tapTempo() {
  const now = performance.now(); metro.taps = metro.taps.filter((t) => now - t < 3000); metro.taps.push(now);
  if (metro.taps.length >= 2) {
    const gaps = []; for (let i = 1; i < metro.taps.length; i++) gaps.push(metro.taps[i] - metro.taps[i - 1]);
    const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length; setBpm(60000 / avg);
  }
}

const tune = { name: null, base: 442, osc: null, gain: null, vol: 0.35 };
const TUNE_NOTES = [{ name: 'C2', semi: -33 }, { name: 'G2', semi: -26 }, { name: 'D3', semi: -19 }, { name: 'A3', semi: -12 }, { name: 'A4', semi: 0 }];
function noteFreq(n) { return tune.base * Math.pow(2, n.semi / 12); }
function buildToneButtons() {
  const row = $id('toneRow'); row.innerHTML = '';
  for (const n of TUNE_NOTES) {
    const b = document.createElement('button'); b.className = 'btn small'; b.dataset.note = n.name;
    b.textContent = `${n.name} · ${noteFreq(n).toFixed(1)}Hz`;
    b.addEventListener('click', () => toggleTone(n)); row.appendChild(b);
  }
  $id('tunerBase').value = String(tune.base);
}
function toggleTone(n) {
  stopTone();
  if (tune.name === n.name) { tune.name = null; return; }
  unlockAudio(); const ctx = ac(); const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = 'sine'; o.frequency.value = noteFreq(n);
  g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(Math.max(0.001, tune.vol * 0.6), ctx.currentTime + 0.06);
  o.connect(g); g.connect(ctx.destination); o.start();
  tune.osc = o; tune.gain = g; tune.name = n.name;
  $$('#toneRow button').forEach((b) => b.classList.toggle('on', b.dataset.note === n.name));
}
function stopTone() {
  if (tune.osc) { try { const ctx = ac(); tune.gain.gain.cancelScheduledValues(ctx.currentTime); tune.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03); tune.osc.stop(ctx.currentTime + 0.15); } catch (e) {} }
  tune.osc = null; tune.gain = null; tune.name = null;
  $$('#toneRow button').forEach((b) => b.classList.remove('on'));
}

const timer = { running: false, start: 0, elapsed: 0, iv: null };
function renderTimer() {
  const ms = timer.elapsed + (timer.running ? performance.now() - timer.start : 0);
  const s = Math.floor(ms / 1000); $id('timerVal').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
function timerToggle() {
  if (timer.running) { timer.elapsed += performance.now() - timer.start; timer.running = false; clearInterval(timer.iv); $id('timerToggle').textContent = '▶ 시작'; }
  else { timer.start = performance.now(); timer.running = true; timer.iv = setInterval(renderTimer, 200); $id('timerToggle').textContent = '⏸ 정지'; }
  renderTimer();
}
function timerReset() { timer.running = false; clearInterval(timer.iv); timer.elapsed = 0; $id('timerToggle').textContent = '▶ 시작'; renderTimer(); }

/* ---- 녹음 ---- */
const rec = { mr: null, chunks: [], stream: null, recording: false, t0: 0, iv: null, blob: null, url: null, mime: '' };
async function recToggle() {
  if (rec.recording) {
    try { rec.mr.stop(); } catch (e) {}
    rec.recording = false; clearInterval(rec.iv);
    $id('recToggle').classList.remove('recording'); $id('recToggle').innerHTML = '<svg class="ic inline-ic"><use href="#i-mic"/></svg> 녹음 시작';
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { toast('이 브라우저는 녹음을 지원하지 않아요'); return; }
  try {
    unlockAudio();
    rec.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    rec.chunks = [];
    rec.mr = new MediaRecorder(rec.stream);
    rec.mr.ondataavailable = (e) => { if (e.data && e.data.size) rec.chunks.push(e.data); };
    rec.mr.onstop = () => {
      rec.mime = rec.mr.mimeType || 'audio/webm';
      rec.blob = new Blob(rec.chunks, { type: rec.mime });
      if (rec.url) URL.revokeObjectURL(rec.url);
      rec.url = URL.createObjectURL(rec.blob);
      const au = $id('recAudio'); au.src = rec.url; au.classList.remove('hidden');
      $id('recSave').classList.remove('hidden');
      if (rec.stream) rec.stream.getTracks().forEach((t) => t.stop());
      rec.stream = null;
    };
    rec.mr.start(); rec.recording = true; rec.t0 = performance.now();
    $id('recToggle').classList.add('recording'); $id('recToggle').innerHTML = '■ 녹음 정지';
    $id('recTime').textContent = '00:00';
    rec.iv = setInterval(() => {
      const s = Math.floor((performance.now() - rec.t0) / 1000);
      $id('recTime').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }, 250);
    toast('녹음을 시작해요. 연주가 끝나면 ■ 녹음 정지를 누르세요', 2200);
  } catch (e) { console.warn('record failed', e); toast('마이크 권한이 필요해요'); }
}
function recSave() {
  if (!rec.blob) return;
  const ext = /mp4|aac/.test(rec.mime) ? 'm4a' : /ogg/.test(rec.mime) ? 'ogg' : 'webm';
  const d = new Date(); const p = (n) => String(n).padStart(2, '0');
  downloadBlob(rec.blob, `트리니티스코어_녹음_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.${ext}`);
  toast('녹음 파일을 저장했어요');
}

/* ---- 1옥타브 건반 ---- */
const KEYS_WHITE = [[60, '도', 'C4'], [62, '레', 'D4'], [64, '미', 'E4'], [65, '파', 'F4'], [67, '솔', 'G4'], [69, '라', 'A4'], [71, '시', 'B4'], [72, '도', 'C5']];
const KEYS_BLACK = [[61, 0], [63, 1], [66, 3], [68, 4], [70, 5]];
const keyVoices = new Map();
function keyFreq(midi) { return 442 * Math.pow(2, (midi - 69) / 12); }
function playKey(midi) {
  if (keyVoices.has(midi)) return;
  unlockAudio(); const ctx = ac();
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.7);
  const o1 = ctx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = keyFreq(midi);
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = keyFreq(midi) * 2; const g2 = ctx.createGain(); g2.gain.value = 0.16;
  o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(ctx.destination); o1.start(); o2.start();
  keyVoices.set(midi, { o1, o2, g });
  setTimeout(() => { if (keyVoices.has(midi)) stopKey(midi); }, 1700);
}
function stopKey(midi) {
  const v = keyVoices.get(midi); if (!v) return; keyVoices.delete(midi);
  try { const ctx = ac(); v.g.gain.cancelScheduledValues(ctx.currentTime); v.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08); v.o1.stop(ctx.currentTime + 0.4); v.o2.stop(ctx.currentTime + 0.4); } catch (e) {}
}
function buildKeys() {
  const wrap = $id('keysWrap'); if (!wrap) return;
  wrap.innerHTML = '';
  KEYS_WHITE.forEach(([midi, ko, en], i) => {
    const k = document.createElement('div'); k.className = 'kw'; k.dataset.midi = String(midi);
    k.innerHTML = `<span>${ko} <small>${en}</small></span>`;
    k.style.flex = '1'; k.addEventListener('pointerdown', (e) => { e.preventDefault(); k.classList.add('down'); playKey(midi); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => k.addEventListener(ev, () => { k.classList.remove('down'); stopKey(midi); }));
    wrap.appendChild(k);
  });
  KEYS_BLACK.forEach(([midi, afterIdx]) => {
    const k = document.createElement('div'); k.className = 'kb'; k.dataset.midi = String(midi);
    k.style.left = `calc(${(afterIdx + 1) * 12.5}% - 4.1%)`;
    k.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); k.classList.add('down'); playKey(midi); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => k.addEventListener(ev, () => { k.classList.remove('down'); stopKey(midi); }));
    wrap.appendChild(k);
  });
}
function openTools(section) {
  openModal('modalTools');
  if (section) {
    const el = $id(section === 'metro' ? 'secMetro' : section === 'timer' ? 'secTimer' : 'secTuner');
    if (el) setTimeout(() => { try { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {} }, 80);
  }
}

/* ==========================================================================
   블루투스 페달 · 키보드
   ========================================================================== */
const PEDAL_DEFAULT = {
  prev: ['ArrowLeft', 'PageUp', 'ArrowUp'], next: ['ArrowRight', 'PageDown', 'ArrowDown', 'Space', 'Enter'],
  debounce: 350, halfSync: true, customPrev: '', customNext: '',
};
let pedal = loadPedal();
function loadPedal() {
  try { const raw = localStorage.getItem('ts_pedal_v1'); if (raw) return Object.assign({}, PEDAL_DEFAULT, JSON.parse(raw)); } catch (e) {}
  return Object.assign({}, PEDAL_DEFAULT);
}
function savePedal() { try { localStorage.setItem('ts_pedal_v1', JSON.stringify(pedal)); } catch (e) {} }
let pedalLearn = null;
const lastPedalTrigger = { prev: 0, next: 0 };
let pedalLog = [];

function matchPedal(e) {
  const codes = { prev: [...(pedal.customPrev ? [pedal.customPrev] : []), ...PEDAL_DEFAULT.prev], next: [...(pedal.customNext ? [pedal.customNext] : []), ...PEDAL_DEFAULT.next] };
  for (const dir of ['prev', 'next']) if (codes[dir].includes(e.code) || codes[dir].includes(e.key)) return dir;
  return null;
}
function pedalTrigger(dir, e, force) {
  const now = performance.now();
  const dt = now - lastPedalTrigger[dir];
  if (!force && dt < pedal.debounce) { logPedal(e, '무시(디바운스)', dir); return; }
  lastPedalTrigger[dir] = now;
  logPedal(e, dir === 'prev' ? '◀ 이전 페이지' : '다음 페이지 ▶', dir);
  if (dir === 'prev') {
    if (S.layout === 'half' && !pedal.halfSync) { stepDir(-1); stepDir(-1); } else stepDir(-1);
  } else {
    if (S.layout === 'half' && !pedal.halfSync) { stepDir(1); stepDir(1); } else stepDir(1);
  }
}
function logPedal(e, result, dir) {
  const code = e ? (e.code || '?') : '(버튼)'; const key = e ? (e.key || '?') : '테스트 버튼';
  pedalLog.unshift({ t: fmtTime(), code, key, result, dir });
  if (pedalLog.length > 10) pedalLog.length = 10;
  renderPedalLog();
  const last = $id('pedalLast');
  if (last) { last.textContent = `${code} · key=${key} → ${result}`; last.classList.toggle('hit', result !== '무시(디바운스)' && !String(result).startsWith('무시')); }
}
function renderPedalLog() {
  const ul = $id('pedalLog'); if (!ul) return;
  ul.innerHTML = pedalLog.map((l) => `<li><span>${esc(l.t)}</span><span>${esc(l.code)} / ${esc(l.key)}</span><span>${esc(l.result)}</span></li>`).join('');
}
window.addEventListener('keydown', (e) => {
  if (pedalLearn) {
    if (e.key === 'Escape') { pedalLearn = null; updatePedalUI(); return; }
    e.preventDefault(); e.stopPropagation();
    const code = e.code || e.key; const was = pedalLearn;
    if (pedalLearn === 'prev') pedal.customPrev = code; else pedal.customNext = code;
    savePedal(); pedalLearn = null; updatePedalUI();
    logPedal(e, '키 학습 완료', was);
    toast(`저장됨: ${code}`); return;
  }
  if (e.key === 'Escape') { if (savePlan) { if (!saveBusy) closeModal(); return; } if (openPopId) { hidePop(); return; } if (S.drawerOpen) { closeDrawer(); return; } if (!$id('modalBackdrop').classList.contains('hidden')) { closeModal(); return; } if (S.uiHidden) { toggleUI(); return; } }
  if (S.drawerOpen || !$id('modalBackdrop').classList.contains('hidden')) return;
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.ctrlKey || e.metaKey) {
    if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    return;
  }
  const dir = matchPedal(e);
  if (dir) { e.preventDefault(); pedalTrigger(dir, e, false); }
}, true);

function updatePedalUI() {
  const ls = $id('learnStatus');
  if (ls) {
    ls.classList.toggle('recording', !!pedalLearn);
    ls.textContent = pedalLearn === 'prev' ? '◇ 이전 페이지 키를 기다리는 중… 지금 페달을 한 번 밟으세요 (Esc 취소)'
      : pedalLearn === 'next' ? '◇ 다음 페이지 키를 기다리는 중… 지금 페달을 한 번 밟으세요 (Esc 취소)' : '';
  }
  const info = $id('pedalMapInfo');
  if (info) {
    info.innerHTML = `이전: ${pedal.customPrev ? `<code>${esc(pedal.customPrev)}</code> (학습됨) + ` : ''}${PEDAL_DEFAULT.prev.map((k) => `<code>${k}</code>`).join(' ')}<br>
      다음: ${pedal.customNext ? `<code>${esc(pedal.customNext)}</code> (학습됨) + ` : ''}${PEDAL_DEFAULT.next.map((k) => `<code>${k}</code>`).join(' ')}`;
  }
  const db = $id('pedalDebounce'); if (db) { db.value = String(pedal.debounce); $id('pedalDebounceVal').textContent = pedal.debounce + 'ms'; }
  const hs = $id('pedalHalfSync'); if (hs) hs.checked = !!pedal.halfSync;
  const rowVal = $id('pedalRowVal'); if (rowVal) rowVal.textContent = (pedal.customPrev || pedal.customNext) ? '학습됨' : '기본 키';
  const ble = $id('bleStatus');
  const hasBLE = ('bluetooth' in navigator);
  const bleBtn = $id('btnBle');
  if (bleBtn) {
    bleBtn.disabled = !hasBLE;
    bleBtn.textContent = hasBLE ? '🔍 블루투스 기기 검색' : '이 브라우저는 Web Bluetooth 미지원';
  }
  if (ble && !ble.dataset.touched) {
    ble.textContent = hasBLE ? '이 브라우저는 Web Bluetooth를 지원합니다.' : '기기 블루투스 설정에서 페달을 연결하면 키보드 모드로 바로 작동합니다.';
    $id('bleGuide').textContent = hasBLE
      ? '페달을 검색해 볼 수 있어요. 대부분의 HID 페달은 GATT 서비스가 없어 "키보드"로만 동작하므로, 기기 블루투스 설정에서 연결한 뒤 위 테스트 창에서 키가 들어오는지 확인하세요.'
      : '아이패드/아이폰 Safari는 Web Bluetooth를 지원하지 않지만, 블루투스 페달은 키보드로 인식되어 위의 키 매핑대로 똑같이 동작합니다. 설정 → Bluetooth에서 페달을 연결한 뒤 위 테스트 창에서 키 신호를 확인하세요.';
  }
}
async function bleSearch() {
  const status = $id('bleStatus'); status.dataset.touched = '1';
  if (!('bluetooth' in navigator)) {
    status.textContent = '이 브라우저는 Web Bluetooth를 지원하지 않습니다. 기기 블루투스 설정에서 페달을 연결하면 키보드 모드로 바로 작동합니다.';
    return;
  }
  status.textContent = '기기 선택 창을 여는 중…';
  try {
    const dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true });
    status.textContent = `선택됨: ${dev.name || '(이름 없음)'} — 연결 시도 중…`;
    dev.addEventListener('gattserverdisconnected', () => { status.textContent = `${dev.name || '기기'} 연결이 끊어졌습니다.`; });
    try {
      const server = await dev.gatt.connect();
      const services = await server.getPrimaryServices();
      status.textContent = `연결됨: ${dev.name || '(이름 없음)'} · GATT 서비스 ${services.length}개. BLE MIDI/HID 페달이면 페달을 밟아 위 테스트 창에 신호가 들어오는지 확인하세요.`;
    } catch (err) {
      status.textContent = `선택됨: ${dev.name || '(이름 없음)'} · GATT 연결 없음(HID 키보드 전용 페달일 수 있음). 기기 블루투스 설정에서 연결하면 키보드 키로 들어오며, 위 테스트 창에서 확인할 수 있습니다.`;
    }
  } catch (err) {
    if (err && (err.name === 'NotFoundError' || /cancel/i.test(err.message || ''))) status.textContent = '기기 선택을 취소했습니다.';
    else status.textContent = '블루투스 검색을 열 수 없습니다: ' + ((err && err.message) || err) + ' — 기기 블루투스 설정에서 페달을 연결해 주세요.';
  }
}

/* ------------------------------ 화면 꺼짐 방지 ------------------------------ */
let wakeLock = null;
async function requestWake() {
  if (!S.awake || !('wakeLock' in navigator)) return;
  try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } catch (e) {}
}
function releaseWake() { if (wakeLock) { try { wakeLock.release(); } catch (e) {} wakeLock = null; } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.entries.length) requestWake(); });

/* ==========================================================================
   공유 · 인쇄 · 백업
   ========================================================================== */
async function composePageCanvas(ent, targetW) {
  const dims = getDims(ent.score, ent.p);
  const w = targetW || 1600; const h = Math.round(w * dims.h / dims.w);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const tmp = document.createElement('canvas');
  await renderPageCanvas(ent.score, ent.p, tmp, w);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(tmp, 0, 0, w, h);
  const ann = await getAnn(ent.score.id, ent.p);
  for (const it of ann.items) drawItem(ctx, it, w, h);
  return c;
}
function canvasToBlob(c, type = 'image/png', q) { return new Promise((res) => c.toBlob((b) => res(b), type, q)); }
async function shareFiles(files, title, text) {
  const canFiles = !!(navigator.canShare && navigator.canShare({ files }));
  if (canFiles && navigator.share) {
    try { await navigator.share({ files, title, text }); return 'shared'; }
    catch (err) { if (err && err.name === 'AbortError') return 'cancelled'; console.warn('share failed', err); }
  }
  files.forEach((f) => downloadBlob(f, f.name));
  return 'fallback';
}
function shareText() {
  const ent = currentEntry(); const memo = ($id('shareMemo') && $id('shareMemo').value.trim()) || '';
  if (!ent) return memo;
  return [memo, `「${ent.score.title}」 ${ent.p + 1}쪽`, `트리니티스코어 ${APP_URL}`].filter(Boolean).join('\n');
}
function shareCacheKey() { const ent = currentEntry(); return ent ? ent.score.id + ':' + ent.p : ''; }
async function prepareSharePng() {
  const ent = currentEntry(); if (!ent) return null;
  const key = shareCacheKey();
  if (sharePngCache && sharePngCache.key === key) return sharePngCache.blob;
  const c = await composePageCanvas(ent, 1600); const blob = await canvasToBlob(c, 'image/png');
  if (shareCacheKey() === key) sharePngCache = { key, blob };
  return blob;
}
function setShareStatus(msg) { const el = $id('shareStatus'); if (el) el.textContent = msg || ''; if (msg) toast(msg, 2200); }
async function sharePagePng() {
  const ent = currentEntry(); if (!ent) return;
  setShareStatus('이미지를 만드는 중…');
  const blob = await prepareSharePng();
  const fname = `트리니티스코어_${safeName(ent.score.title)}_p${ent.p + 1}.png`;
  const file = new File([blob], fname, { type: 'image/png' });
  const r = await shareFiles([file], `트리니티스코어 - ${ent.score.title}`, shareText());
  setShareStatus(r === 'shared' ? '공유 시트를 열었어요.' : r === 'cancelled' ? '공유를 취소했어요.' : '공유를 지원하지 않아 이미지 파일로 저장했어요.');
}
async function sharePdf() {
  const ent = currentEntry(); if (!ent) return;
  if (ent.score.kind !== 'pdf') { setShareStatus('이 악보는 이미지 악보예요. 「현재 페이지 이미지」로 보내 주세요.'); return; }
  setShareStatus('PDF를 준비하는 중…');
  const rec = await dbGet('files', ent.score.id + ':0'); if (!rec) { setShareStatus('원본 PDF를 찾지 못했어요.'); return; }
  const fname = safeName(ent.score.title) + '.pdf';
  const file = new File([rec.blob], fname, { type: 'application/pdf' });
  const r = await shareFiles([file], `트리니티스코어 - ${ent.score.title}`, shareText());
  setShareStatus(r === 'shared' ? '공유 시트를 열었어요.' : r === 'cancelled' ? '공유를 취소했어요.' : '공유를 지원하지 않아 PDF 파일로 저장했어요.');
}
function shareEmail() {
  const ent = currentEntry(); if (!ent) return;
  const memo = ($id('shareMemo') && $id('shareMemo').value.trim()) || '';
  const subject = `[트리니티스코어] ${ent.score.title} ${ent.p + 1}쪽`;
  const body = [memo, '', `악보: ${ent.score.title} (${ent.p + 1}쪽)`, `트리니티스코어 앱: ${APP_URL}`, '', '※ 파일 첨부는 앱의 공유 버튼에서 「이메일」을 골라 보내 주세요.'].join('\n');
  const url = 'mailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  window.__lastMailto = url;
  try { const a = document.createElement('a'); a.href = url; a.target = '_self'; document.body.appendChild(a); a.click(); a.remove(); } catch (e) {}
  setShareStatus('이메일 앱의 새 메일 창을 열었어요. (파일 첨부는 「공유」 버튼으로)');
}
async function printPage() {
  const ent = currentEntry(); if (!ent) return;
  try {
    toast('인쇄 미리보기를 여는 중…', 1500);
    const blob = await prepareSharePng();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    let img = $id('printImg');
    if (!img) { img = document.createElement('img'); img.id = 'printImg'; document.body.appendChild(img); }
    await new Promise((res) => { img.onload = res; img.onerror = res; img.src = url; });
    setTimeout(() => { try { window.print(); } catch (e) { console.warn('print failed', e); } setTimeout(() => URL.revokeObjectURL(url), 60000); }, 120);
  } catch (e) { console.error(e); toast('인쇄를 열지 못했어요: ' + (e.message || e)); }
}
async function buildBackup() {
  const scores = await dbAll('scores'); const annotations = await dbAll('annotations'); const setlists = await dbAll('setlists');
  return { app: 'TrinityScore', version: 1, exportedAt: new Date().toISOString(), scores: scores.map((s) => { const c = Object.assign({}, s); delete c.thumb; return c; }), annotations: annotations.map((a) => ({ key: a.key, items: a.items })), setlists };
}
async function shareBackup() {
  setShareStatus('백업을 만드는 중…');
  const data = await buildBackup(); const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const d = new Date(); const fname = `trinityscore-backup-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`;
  const file = new File([blob], fname, { type: 'application/json' });
  const r = await shareFiles([file], '트리니티스코어 필기 백업', `트리니티스코어 필기·메타데이터 백업 (악보 ${data.scores.length}권, 필기 ${data.annotations.length}쪽)`);
  setShareStatus(r === 'shared' ? '공유 시트를 열었어요.' : r === 'cancelled' ? '공유를 취소했어요.' : '공유를 지원하지 않아 JSON 파일로 저장했어요.');
}
async function exportJsonDownload() {
  const data = await buildBackup(); downloadBlob(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), `trinityscore-backup-${Date.now()}.json`); toast('백업 JSON을 저장했어요');
}
async function restoreBackupFile(file) {
  try {
    const data = JSON.parse(await file.text()); if (!data || data.app !== 'TrinityScore') { toast('트리니티스코어 백업 파일이 아니에요'); return; }
    await loadScores(); const ids = new Set(S.scores.map((s) => s.id)); let restored = 0, skipped = 0;
    for (const a of (data.annotations || [])) {
      const sid = a.key.split(':')[0]; if (!ids.has(sid)) { skipped++; continue; }
      const cur = await getAnn(sid, Number(a.key.split(':')[1]));
      const seen = new Set(cur.items.map((i) => JSON.stringify(i)));
      for (const it of a.items) if (!seen.has(JSON.stringify(it))) { cur.items.push(it); restored++; }
      saveAnn(cur.key);
    }
    for (const sl of (data.setlists || [])) if (!S.setlists.find((x) => x.id === sl.id)) { await dbPut('setlists', sl); S.setlists.push(sl); }
    await loadScores(); renderLibrary();
    toast(`백업 복원: 필기 ${restored}개${skipped ? ` · 원본 악보가 없는 ${skipped}쪽은 건너뜀` : ''}`, 4000);
  } catch (e) { toast('백업을 읽지 못했어요: ' + e.message); }
}

/* ==========================================================================
   IMSLP 검색
   ========================================================================== */
const IMSLP_CHIPS = {
  첼로: ['Bach Cello Suites', 'Haydn Cello Concerto No.2', 'Elgar Cello Concerto', 'Lalo Cello Concerto', 'Shostakovich Cello Concerto No.1', 'Popper Studies', 'Duport 21 Etudes'],
  플루트: ['Mozart Flute Concerto K.313', 'Bach Flute Sonatas', 'Debussy Syrinx', 'Faure Fantaisie', 'Chaminade Concertino'],
  피아노: ['Chopin Nocturnes', 'Beethoven Sonatas', 'Debussy Clair de Lune', 'Liszt Consolations'],
  바이올린: ['Bach Violin Sonatas and Partitas', 'Mendelssohn Violin Concerto', 'Sarasate Zigeunerweisen'],
  실내악: ['Schubert String Quintet', 'Dvorak Piano Quintet', 'Mozart String Quartet K.387'],
  전체: ['Bach Cello Suites', 'Elgar Cello Concerto', 'Mozart Flute Concerto K.313', 'Chopin Nocturnes'],
};
const INST_TERM = { 첼로: 'cello', 플루트: 'flute', 피아노: 'piano', 바이올린: 'violin', 실내악: 'chamber' };
let jsonpSeq = 0;
function imslpJsonp(url, timeout = 8000) {
  return new Promise((res, rej) => {
    const cb = '__tsJsonp' + (++jsonpSeq); const s = document.createElement('script'); let done = false;
    const cleanup = () => { done = true; clearTimeout(t); try { delete window[cb]; } catch (e) { window[cb] = undefined; } s.remove(); };
    const t = setTimeout(() => { if (!done) { cleanup(); rej(new Error('timeout')); } }, timeout);
    window[cb] = (data) => { cleanup(); res(data); };
    s.onerror = () => { if (!done) { cleanup(); rej(new Error('network')); } };
    s.src = url + '&callback=' + cb; document.head.appendChild(s);
  });
}
async function imslpSearch(q) {
  const base = 'https://imslp.org/api.php?action=query&list=search&srlimit=10&format=json&srsearch=' + encodeURIComponent(q);
  try { const j = await imslpJsonp(base); if (j && j.query) return j.query.search || []; } catch (e) {}
  try {
    const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 6000);
    const r = await fetch(base + '&origin=*', { signal: ctrl.signal }); clearTimeout(tm);
    if (r.ok) { const j = await r.json(); if (j && j.query) return j.query.search || []; }
  } catch (e) {}
  return null;
}
function imslpUpdateLinks() {
  const q = $id('imslpQ').value.trim(); const inst = $id('imslpInst').value;
  const term = q || (inst !== '전체' ? inst : '');
  $id('imslpDirectLink').href = 'https://imslp.org/index.php?search=' + encodeURIComponent(term);
  $id('imslpGoogleLink').href = 'https://www.google.com/search?q=' + encodeURIComponent('site:imslp.org ' + term);
}
function imslpRenderChips() {
  const inst = $id('imslpInst').value; const box = $id('imslpChips'); box.innerHTML = '';
  (IMSLP_CHIPS[inst] || IMSLP_CHIPS['전체']).forEach((txt) => {
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = txt;
    b.addEventListener('click', () => { $id('imslpQ').value = txt; imslpUpdateLinks(); runImslpSearch(txt); });
    box.appendChild(b);
  });
}
let imslpTimer = null, imslpSearchSeq = 0;
async function runImslpSearch(qRaw) {
  const q = (qRaw !== undefined ? qRaw : $id('imslpQ').value).trim();
  const inst = $id('imslpInst').value;
  imslpUpdateLinks();
  const box = $id('imslpResults');
  if (!q && inst === '전체') { box.innerHTML = '<p class="hint">작곡가나 곡명을 입력하거나, 위의 인기 클래식을 눌러 보세요.</p>'; return; }
  const term = q + (inst !== '전체' && INST_TERM[inst] ? ' ' + INST_TERM[inst] : '');
  const seq = ++imslpSearchSeq;
  box.innerHTML = '<p class="hint">IMSLP에서 찾는 중…</p>';
  const res = await imslpSearch(term);
  if (seq !== imslpSearchSeq) return;
  if (res === null) {
    box.innerHTML = `<div class="imslp-fallback">자동 검색을 불러오지 못했어요.<br>IMSLP가 잠시 응답하지 않거나 이 네트워크에서 막힌 경우예요.<br>아래의 <b>「IMSLP에서 직접 검색」</b> 버튼으로 바로 찾아보세요.</div>`;
    return;
  }
  if (!res.length) { box.innerHTML = '<p class="hint">검색 결과가 없습니다. 영문 제목으로 바꾸거나 「구글 보조 검색」을 눌러 보세요.</p>'; return; }
  box.innerHTML = '';
  for (const item of res) {
    const title = item.title || ''; const link = 'https://imslp.org/wiki/' + encodeURIComponent(title.replace(/ /g, '_'));
    const rawSnip = (item.snippet || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    let snip = rawSnip.replace(/\|?File Name \d+=PMLP\S+/g, '').replace(/\|+/g, ' · ').trim();
    if (!snip || /^#REDIRECT/i.test(snip)) snip = 'IMSLP 작품 페이지 — 열어서 PDF를 내려받으세요';
    snip = snip.slice(0, 110);
    const row = document.createElement('div'); row.className = 'imslp-item';
    const t = document.createElement('div'); t.className = 't'; t.textContent = title;
    const s = document.createElement('div'); s.className = 's'; s.textContent = snip || 'IMSLP 작품 페이지';
    const a = document.createElement('div'); a.className = 'a';
    const l1 = document.createElement('a'); l1.className = 'btn small primary'; l1.href = link; l1.target = '_blank'; l1.rel = 'noopener'; l1.textContent = 'IMSLP에서 열기 ↗';
    const l2 = document.createElement('a'); l2.className = 'btn small'; l2.href = 'https://www.google.com/search?q=' + encodeURIComponent('site:imslp.org ' + title + ' PDF'); l2.target = '_blank'; l2.rel = 'noopener'; l2.textContent = 'PDF 링크 구글 검색 ↗';
    a.append(l1, l2); row.append(t, s, a); box.appendChild(row);
  }
}

/* ==========================================================================
   정보 시트
   ========================================================================== */
let infoScore = null, infoEditing = false;
function infoFields() { return $$('#modalInfo .ifield input[data-f]'); }
async function fillInfo() {
  const sc = infoScore; if (!sc) return;
  $id('infoTitle').textContent = sc.title || '악보';
  $id('infoCover').innerHTML = coverHTML(sc);
  $id('infoType').textContent = sc.builtIn ? '기본 데모' : '사용자';
  $id('infoId').textContent = sc.fileName || `${sc.title}${sc.kind === 'pdf' ? '.pdf' : ' (이미지)'}`;
  $id('infoLast').textContent = fmtDate(sc.lastOpenedAt || sc.updatedAt || sc.createdAt);
  $id('infoPages').textContent = (sc.pageCount || 0) + '쪽';
  infoFields().forEach((inp) => { inp.value = sc[inp.dataset.f] || ''; inp.readOnly = !infoEditing; inp.placeholder = '-'; });
  $id('infoEdit').textContent = infoEditing ? '완료' : '편집';
  $id('modalInfo').querySelector('.info-body').classList.toggle('editing', infoEditing);
  $id('infoCoverRow').classList.toggle('hidden', !infoEditing);
  renderInfoTags();
  $id('infoSize').textContent = '계산 중…';
  let total = sc.sizeBytes || 0;
  if (!total) {
    try { for (let i = 0; i < sc.pageCount; i++) { const rec = await dbGet('files', sc.id + ':' + i); if (rec && rec.blob) total += rec.blob.size; } } catch (e) {}
    if (total) { sc.sizeBytes = total; try { await dbPut('scores', sc); } catch (e) {} }
  }
  if (infoScore === sc) $id('infoSize').textContent = fmtBytes(total);
}
function renderInfoTags() {
  const sc = infoScore; if (!sc) return;
  const box = $id('infoTags'); box.innerHTML = '';
  const tags = sc.tags || [];
  tags.forEach((t) => {
    const chip = document.createElement('span'); chip.className = 'itag'; chip.innerHTML = `<span>${esc(t)}</span>`;
    if (infoEditing) { const b = document.createElement('button'); b.title = '태그 빼기'; b.innerHTML = '<svg class="ic"><use href="#i-x"/></svg>'; b.addEventListener('click', async () => { sc.tags = (sc.tags || []).filter((x) => x !== t); sc.updatedAt = Date.now(); await dbPut('scores', sc); renderInfoTags(); renderLibrary(); }); chip.appendChild(b); }
    box.appendChild(chip);
  });
  if (!tags.length && !infoEditing) { const s = document.createElement('span'); s.className = 'itag-add'; s.textContent = '태그 없음'; box.appendChild(s); }
  if (infoEditing) { const add = document.createElement('button'); add.className = 'itag-add'; add.textContent = '+ 태그 추가'; add.addEventListener('click', () => { $id('infoTagInput').classList.remove('hidden'); $id('infoTagInput').focus(); }); if (!box.querySelector('.itag-add')) box.appendChild(add); }
  $id('infoTagInput').classList.toggle('hidden', !infoEditing);
}
async function infoAddTag() {
  const sc = infoScore; if (!sc) return;
  const raw = $id('infoTagInput').value.trim().replace(/^#/, ''); if (!raw) return;
  sc.tags = sc.tags || [];
  raw.split(',').map((x) => x.trim()).filter(Boolean).forEach((t) => { if (!sc.tags.includes(t)) sc.tags.push(t); });
  sc.updatedAt = Date.now(); await dbPut('scores', sc); $id('infoTagInput').value = '';
  renderInfoTags(); renderLibrary();
}
async function toggleInfoEdit() {
  const sc = infoScore; if (!sc) return;
  if (infoEditing) {
    // 저장
    collectInfoFields();
    sc.updatedAt = Date.now();
    try { await dbPut('scores', sc); } catch (e) {}
    infoEditing = false; await fillInfo(); renderLibrary(); renderTabs(); updateChrome();
    toast('악보 정보를 저장했어요');
  } else {
    infoEditing = true; await fillInfo();
  }
}
async function openInfo() {
  const ent = currentEntry(); if (!ent) return;
  hidePop(); infoScore = ent.score; infoEditing = false;
  setShareStatus('');
  $id('infoMoreRow').classList.add('hidden');
  openModal('modalInfo');
  await fillInfo();
}
function collectInfoFields() {
  const sc = infoScore; if (!sc) return;
  infoFields().forEach((inp) => { sc[inp.dataset.f] = inp.value.trim(); });
  if (!sc.title) sc.title = '제목 없는 악보';
}
async function onCoverFile(file) {
  if (!file || !infoScore) return;
  try {
    collectInfoFields();
    const bmp = await loadImageBlob(file); const tw = 480, th = Math.round(tw * bmp.height / bmp.width);
    const c = document.createElement('canvas'); c.width = tw; c.height = th; c.getContext('2d').drawImage(bmp, 0, 0, tw, th);
    try { bmp.close(); } catch (e) {}
    infoScore.coverImg = c.toDataURL('image/jpeg', 0.82); delete infoScore.coverMode;
    infoScore.updatedAt = Date.now();
    await dbPut('scores', infoScore); await fillInfo(); renderLibrary(); renderTabs(); updateChrome();
    toast('책 표지를 바꿨어요');
  } catch (e) { toast('표지 이미지를 읽지 못했어요'); }
}
async function setCoverMode(mode) {
  if (!infoScore) return;
  collectInfoFields();
  if (mode === 'auto') { delete infoScore.coverImg; delete infoScore.coverMode; }
  else if (mode === 'thumb') { delete infoScore.coverImg; infoScore.coverMode = 'thumb'; }
  delete infoScore.coverThumb;
  infoScore.updatedAt = Date.now(); await dbPut('scores', infoScore); await fillInfo(); renderLibrary(); renderTabs(); updateChrome();
}

/* ==========================================================================
   설정 패널
   ========================================================================== */
const SET_TITLES = { main: '설정', detail: '세부 설정', pedal: '페이지 넘기기', trash: '휴지통', backup: '공유 및 백업', guide: '사용 안내', about: '앱 정보' };
let setView = 'main';
function showSetView(view) {
  setView = view;
  $$('#modalSettings .set-view').forEach((v) => v.classList.toggle('hidden', v.dataset.view !== view));
  $id('setTitle').textContent = SET_TITLES[view] || '설정';
  $id('setBack').classList.toggle('hidden', view === 'main');
  const body = $('#modalSettings .set-body'); if (body) body.scrollTop = 0;
  if (view === 'trash') renderTrash();
  if (view === 'detail') syncDetailUI();
  if (view === 'main') syncSettingsMain();
  if (view === 'pedal') { updatePedalUI(); renderPedalLog(); }
  if (view === 'about') $id('aboutText').textContent = `트리니티스코어 (TrinityScore) v13 · ${S.scores.filter((s) => !s.deletedAt).length}권의 악보 · ${S.setlists.length}개의 곡목록 · 오프라인 PWA · 악보와 필기는 이 기기의 IndexedDB에만 저장됩니다.`
    + (('wakeLock' in navigator) ? '' : ' · 이 브라우저(iOS Safari)는 화면 꺼짐 방지(Wake Lock)를 지원하지 않아요. iPad 설정 → 디스플레이 및 밝기 → 자동 잠금을 「안 함」으로 두면 연주 중 화면이 꺼지지 않아요.');
}
function openSettings(view = 'main') {
  $id('modalSettings').classList.remove('hidden');
  showSetView(view);
  updatePedalUI();
}
function closeSettings() { $id('modalSettings').classList.add('hidden'); }
function syncSettingsMain() {
  const trashed = S.scores.filter((s) => s.deletedAt).length;
  $id('trashRowVal').textContent = trashed ? `${trashed}권` : '';
  $id('pedalRowVal').textContent = (pedal.customPrev || pedal.customNext) ? '학습됨' : '기본 키';
}
function syncDetailUI() {
  $$('#themeRow .chip').forEach((c) => c.classList.toggle('on', c.dataset.theme === S.theme));
  $id('chkPenOnly').checked = S.penOnly;
  $id('chkAwake').checked = S.awake;
  $id('chkGesture2').checked = S.gesture;
  $id('awakeHint').textContent = ('wakeLock' in navigator) ? '' : '※ 이 브라우저(iOS Safari)는 화면 꺼짐 방지를 지원하지 않아요. iPad 설정 → 디스플레이 및 밝기 → 자동 잠금을 「안 함」으로 두세요.';
  const ent = currentEntry();
  $id('backupAbout').textContent = `트리니티스코어 (TrinityScore) · ${ent ? ent.score.title : ''} · ${S.entries.length}쪽 · 오프라인 PWA · 악보와 필기는 이 기기의 IndexedDB에만 저장됩니다.`;
}
function renderTrash() {
  const box = $id('trashList'); box.innerHTML = '';
  const list = S.scores.filter((s) => s.deletedAt).sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0));
  if (!list.length) { box.innerHTML = '<div class="trash-empty">휴지통이 비어 있어요.</div>'; $id('btnTrashEmpty').classList.add('hidden'); return; }
  $id('btnTrashEmpty').classList.remove('hidden');
  for (const sc of list) {
    const row = document.createElement('div'); row.className = 'trash-row';
    row.innerHTML = `${coverHTML(sc)}<div class="trash-info"><b>${esc(sc.title)}</b><small>${fmtDate(sc.deletedAt)} 삭제 · ${sc.pageCount}쪽</small></div>
      <button class="btn small" data-t="restore">복원</button><button class="btn small ghost danger" data-t="purge">완전 삭제</button>`;
    row.querySelector('[data-t="restore"]').addEventListener('click', async () => { delete sc.deletedAt; sc.updatedAt = Date.now(); await dbPut('scores', sc); await loadScores(); renderTrash(); renderLibrary(); toast(`「${sc.title}」 복원했어요`); });
    row.querySelector('[data-t="purge"]').addEventListener('click', async () => {
      const ok = await confirmAsk('완전 삭제', `「${sc.title}」 악보를 완전히 지울까요?\n필기와 원본 파일도 함께 사라지고 되돌릴 수 없어요.`, '완전 삭제'); if (!ok) return;
      await purgeScore(sc.id); renderTrash(); toast('완전히 삭제했어요');
    });
    box.appendChild(row);
  }
}
async function purgeScore(id) {
  const sc = S.scores.find((s) => s.id === id); const pc = sc ? sc.pageCount : 0;
  for (let i = 0; i < pc; i++) { await dbDel('files', id + ':' + i); await dbDel('annotations', id + ':' + i); }
  await dbDel('scores', id);
  for (const sl of S.setlists) if (sl.items.includes(id)) { sl.items = sl.items.filter((x) => x !== id); await dbPut('setlists', sl); }
  dropScoreCaches(id); S.scores = S.scores.filter((s) => s.id !== id);
  await closeTabsOfScore(id); pruneTabs(); syncEntriesFromTab(); renderTabs();
  if (!S.entries.length) renderStage();
}

/* ==========================================================================
   모달 공통
   ========================================================================== */
function openModal(id) {
  $id('modalBackdrop').classList.remove('hidden');
  $$('#modalBackdrop .sheet').forEach((s) => s.classList.toggle('hidden', s.id !== id));
}
function closeModal() {
  $id('modalBackdrop').classList.add('hidden');
  savePlan = null;
  if (pedalLearn) { pedalLearn = null; updatePedalUI(); }
}

/* ==========================================================================
   UI 와이어링
   ========================================================================== */
function initDots() {
  const box = $id('pageDots'); let dragging = false;
  const idxFromX = (clientX) => {
    const dots = $$('.dot', $id('dotsTrack')); const n = dots.length; if (!n) return 0; if (n === 1) return 0;
    const f = dots[0].getBoundingClientRect(), l = dots[n - 1].getBoundingClientRect();
    const cx0 = f.left + f.width / 2, cx1 = l.left + l.width / 2;
    const r = clamp((clientX - cx0) / Math.max(1, cx1 - cx0), 0, 1); return Math.round(r * (n - 1));
  };
  box.addEventListener('pointerdown', (e) => {
    if ($id('viewer').classList.contains('ui-hidden') || !S.entries.length) return;
    dragging = true; box.classList.add('dragging'); try { box.setPointerCapture(e.pointerId); } catch (err) {}
    const i = idxFromX(e.clientX); if (i !== S.idx) jumpPage(i); e.preventDefault();
  });
  box.addEventListener('pointermove', (e) => { if (!dragging) return; const i = idxFromX(e.clientX); if (i !== S.idx) jumpPage(i); });
  const end = () => { dragging = false; box.classList.remove('dragging'); positionKnob(); };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
}

function wireUI() {
  /* ---------- 뷰어 상단 ---------- */
  $id('btnDrawer').addEventListener('click', () => openDrawer(S.drawerTab));
  $id('btnFullscreen').addEventListener('click', () => { hidePop(); setFullscreen(true); });
  $id('stageEmptyBtn').addEventListener('click', () => openDrawer('download'));
  $id('btnGesture').addEventListener('click', () => {
    showPop('popGesture', $id('btnGesture'), { markOn: true });
    if (openPopId === 'popGesture') $id('gestureZones').classList.remove('hidden');
  });
  $id('chkGesture').addEventListener('change', (e) => { S.gesture = e.target.checked; localStorage.setItem('ts_gesture', S.gesture ? '1' : '0'); $id('chkGesture2').checked = S.gesture; });
  $id('edgeMetro').addEventListener('click', () => {
    showPop('popMetro', $id('edgeMetro'), { markOn: true });
    if (openPopId === 'popMetro') $id('edgeMetro').classList.add('on');
  });
  $id('edgePrev').addEventListener('click', () => stepDir(-1));
  $id('edgeNext').addEventListener('click', () => stepDir(1));
  $id('pageDots').addEventListener('click', (e) => { if (e.target.classList.contains('dot')) jumpPage(parseInt(e.target.dataset.i, 10)); });

  /* ---------- 하단 5버튼 ---------- */
  $$('#bottomBar .btool[data-pop]').forEach((b) => b.addEventListener('click', () => {
    const pop = b.dataset.pop;
    if (pop === 'info') { openInfo(); return; }
    if (pop === 'popFav') { showPop('popFav', b, { markOn: true }); if (openPopId === 'popFav') renderFavList(); return; }
    if (pop === 'popAdjust') {
      S.adjMode = 'doc'; S.adjSel = 0;   // v13: 열면 항상 '전체'에서 시작(현재 페이지는 눌러서 고른다)
      $id('adjMore')?.classList.add('hidden');
      $id('btnAdjMore')?.setAttribute('aria-expanded', 'false');
      showPop('popAdjust', b, { markOn: true });
      if (openPopId === 'popAdjust') { syncAdjustUI(); requestAnimationFrame(layoutPop); }
      return;
    }
    if (pop === 'popPage') {
      showPop('popPage', b, { markOn: true });
      if (openPopId === 'popPage') { setPageSeg('nav'); updateChrome(); }
      return;
    }
  }));
  $id('btnInkMode').addEventListener('click', () => { hidePop(); setInkMode(true); toast('필기모드 — 위 필기바에서 펜을 골라 쓰세요', 1400); });
  $id('btnInkExit').addEventListener('click', () => { setInkMode(false); });
  // v16: 전체 화면에서 펜 버튼 하나로 바로 필기 시작 · 필기바 접기/펼치기
  $id('fsInkBtn')?.addEventListener('click', () => { setInkMode(true); toast('필기 시작 — 펜으로 바로 쓰면 돼요', 1200); });
  $id('fsInkMini')?.addEventListener('click', () => setInkBarMini(false));
  // v19: 임시 확대 중 뜼는 미니 배지(1.5× · 원래대로) — 누르면 저장된 기본 크기(1.0×)로 복귀
  $id('tzBadge')?.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (tzActive() || tpinch || panTouch) { resetTempZoom(false); toast('원래 크기로 돌아왔어요', 1000); }
  });
  $id('btnInkMini')?.addEventListener('click', () => setInkBarMini(true));

  /* ---------- 필기 퀵 색상 (파랑·빨강·검정 펜 / 노랑·연두 형광펜) ---------- */
  $$('#inkBar .iq').forEach((b) => b.addEventListener('click', () => {
    S.tool = b.dataset.quick; S.color = b.dataset.color;
    const hv = hexToHsv(S.color); CP.h = hv.h; CP.s = hv.s; CP.v = hv.v;
    S.alpha = 1; CP.a = 1;
    buildInkTray(null);
    syncInkTools(); drawCP();
  }));

  /* ---------- 필기 툴바 ---------- */
  $id('inkColorBtn').addEventListener('click', () => {
    buildInkTray(null);
    showPop('popColor', $id('inkColorBtn'), { markOn: true });
    if (openPopId === 'popColor') { const hv = hexToHsv(S.color); CP.h = hv.h; CP.s = hv.s; CP.v = hv.v; CP.a = S.alpha; drawCP(); syncInkTools(); }
  });
  $id('cpHi').addEventListener('click', () => { S.tool = S.tool === 'hi' ? 'pen' : 'hi'; syncInkTools(); });
  $$('#inkBar .itool[data-ink]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.ink;
    if (k === 'stamp') {
      if (S.tool === 'stamp' && !$id('inkTray').classList.contains('hidden')) { S.tool = 'pen'; buildInkTray(null); syncInkTools(); return; }
      S.tool = 'stamp'; buildInkTray('stamp');
    } else if (k === 'shape') {
      if (S.tool === 'shape' && !$id('inkTray').classList.contains('hidden')) { S.tool = 'pen'; buildInkTray(null); syncInkTools(); return; }
      S.tool = 'shape'; buildInkTray('shape');
    } else if (k === 'text') {
      S.tool = 'text'; buildInkTray(null); toast('메모를 넣을 위치를 악보에서 탭하세요', 1600);
    } else if (k === 'eraser') {
      S.tool = 'eraser'; buildInkTray(null);
    }
    syncInkTools();
  }));
  $id('btnUndo').addEventListener('click', undo);
  $id('btnRedo').addEventListener('click', redo);

  /* ---------- 즐겨찾기 · 페이지 조정(여백 자르기) ---------- */
  $id('favAdd').addEventListener('click', favAddCurrent);
  // v12: 크기 조절 슬라이더 — '문서 전체' / '현재 페이지' 범위로 0%(원본) ~ 100%(잉크 경계) ~ 160%(음표만) ~ 200%(확대 1.5배)
  $id('sizeSlider').addEventListener('input', (e) => {
    const cur = currentEntry(); if (!cur) return;
    const tgt = adjTargetEntry(); const ent = tgt ? tgt.ent : cur; const sc = ent.score;
    const v = clamp(parseInt(e.target.value, 10) || 0, 0, SIZE_MAX);
    if (S.adjMode === 'page') {
      if (!sc.pageSize) sc.pageSize = {};
      sc.pageSize[ent.p] = v;
      if (sc.pageAuto) delete sc.pageAuto[ent.p];
    } else {
      sc.crop = Math.min(v, SIZE_CROP);
      sc.fitZoom = v > SIZE_CROP ? zoomFromSize(v) : 1;
      sc.cropAuto = false;
      delete sc.pageSize; delete sc.pageAuto;
    }
    $id('sizeVal').textContent = sizeLabel(sc, ent.p, v);
    $id('btnAutoCrop').classList.remove('on');
    const zs = $id('zoomSlider'), zv = $id('zoomVal');
    if (zs) zs.value = String(Math.round(scoreZoom(sc) * 100));
    if (zv) zv.textContent = Math.round(scoreZoom(sc) * 100) + '%';
    const ink = inkBoxOf(sc, ent.p);
    if (v > 0 && (!ink || ink.v !== INK_BOX_V)) {
      ensureInkBoxesForStage().then(() => { applyLiveCrop(sc.id); scheduleRender(40); });
    } else {
      applyLiveCrop(sc.id);
    }
    scheduleRender(220);
  });
  $id('sizeSlider').addEventListener('change', () => {
    const tgt = adjTargetEntry(); if (!tgt) return;
    saveScoreRecord(tgt.ent.score, true); scheduleRender(30);
  });
  // v12: 문서 전체 / 현재 페이지 세그먼트
  $$('#adjScope .seg-btn').forEach((b) => b.addEventListener('click', () => {
    const mode = b.dataset.scope === 'page' ? 'page' : 'doc';
    S.adjMode = mode; S.adjSel = 0;
    const cur = currentEntry();
    if (cur && mode === 'doc') {
      // 전체로 돌아오면 쪽별 override를 지워 왼쪽·오른쪽이 함께 움직이게 통일
      if (clearPageOverrides(cur.score)) { saveScoreRecord(cur.score, true); applyLiveCrop(cur.score.id); scheduleRender(30); }
      toast('전체 — 양쪽 페이지가 함께 조절돼요', 1200);
    } else toast('현재 페이지 — 고른 쪽만 조절돼요', 1200);
    syncAdjustUI();
    requestAnimationFrame(layoutPop);
  }));
  // v12: 2페이지 펼침면에서 '현재 페이지' 대상 쪽 고르기(왼쪽/오른쪽)
  $$('#adjPagePick .pick-btn').forEach((b) => b.addEventListener('click', () => {
    S.adjSel = b.dataset.sel === '1' ? 1 : 0;
    syncAdjustUI();
  }));
  // v12: 초기화 — 현재 모드 범위만 0% 원본으로
  $id('btnSizeReset').addEventListener('click', () => {
    const cur = currentEntry(); if (!cur) return;
    const tgt = adjTargetEntry(); const ent = tgt ? tgt.ent : cur; const sc = ent.score;
    if (S.adjMode === 'page') {
      if (!sc.pageSize) sc.pageSize = {};
      sc.pageSize[ent.p] = 0;
      if (sc.pageAuto) delete sc.pageAuto[ent.p];
    } else {
      sc.crop = 0; sc.cropAuto = false; sc.fitZoom = 1; sc.trimY = 0; sc.trimX = 0; sc.fill = false;
      delete sc.pageSize; delete sc.pageAuto;
    }
    syncAdjustUI(); applyLiveCrop(sc.id); saveScoreRecord(sc, true); scheduleRender(30);
    toast(S.adjMode === 'page' ? '이 쪽을 0% 원본 크기로 되돌렸어요' : '문서 전체를 0% 원본 크기로 되돌렸어요', 1500);
  });
  // v13: '세부' 접이식(버튼) — 펼쳐도 미니 바가 위로만 자라고, layoutPop이 다시 하단 고정
  $id('btnAdjMore')?.addEventListener('click', () => {
    const box = $id('adjMore'); if (!box) return;
    const open = box.classList.toggle('hidden') === false;
    $id('btnAdjMore').setAttribute('aria-expanded', open ? 'true' : 'false');
    $id('btnAdjMore').classList.toggle('on', open);
    const lab = $id('btnAdjMore').querySelector('span'); if (lab) lab.textContent = open ? '세부 ▴' : '세부 ▾';
    requestAnimationFrame(layoutPop);
  });
  // v13: 미니 바에서 바로 전체 화면 토글 — 전체 화면에서도 미니 바가 화면 맨 아래에 낮게 남아 크기를 보며 조절
  $id('btnPopFs')?.addEventListener('click', () => {
    toggleUI(true);
    syncAdjustUI();
    requestAnimationFrame(layoutPop);
    setTimeout(layoutPop, 80);
  });
  // v10: 위·아래 / 좌·우 더 자르기 — 서로 독립적인 미세 트림(쪽당 %). 가로 Vc. I 같은 음표 라벨을 살리려면 위·아래만 올린다
  const onTrimInput = (key) => (e) => {
    const ent = currentEntry(); if (!ent) return;
    const max = key === 'trimY' ? 40 : 30;
    const v = clamp(parseInt(e.target.value, 10) || 0, 0, max);
    if (S.adjMode === 'doc') clearPageOverrides(ent.score);
    ent.score[key] = v;
    syncTrimUI(ent.score);
    applyLiveCrop(ent.score.id);
    scheduleRender(220);
  };
  $id('trimYSlider').addEventListener('input', onTrimInput('trimY'));
  $id('trimXSlider').addEventListener('input', onTrimInput('trimX'));
  $id('trimYSlider').addEventListener('change', () => { const ent = currentEntry(); if (!ent) return; saveScoreRecord(ent.score, true); scheduleRender(30); });
  $id('trimXSlider').addEventListener('change', () => { const ent = currentEntry(); if (!ent) return; saveScoreRecord(ent.score, true); scheduleRender(30); });
  // v11: 화면 꽉 채우기(세로 기준) — 2페이지 펼침면에서도 세로 빈 띠가 사라지도록 화면 높이를 100% 채운다(가로가 넘치면 가운데 정렬·드래그로 이동)
  $id('btnFillMode').addEventListener('click', () => {
    const ent = currentEntry(); if (!ent) return;
    const sc = ent.score;
    if (S.adjMode === 'doc') clearPageOverrides(sc);
    sc.fill = !sc.fill;
    saveScoreRecord(sc, true);
    syncAdjustUI();
    applyLiveCrop(sc.id);
    scheduleRender(30);
    toast(sc.fill ? '화면 꽉 채우기 — 위아래 빈 띠 없이 악보가 화면 높이를 꽉 채웠어요' : '화면 꽉 채우기 꺼짐 — 두 쪽이 한눈에 들어와요', 1800);
  });
  // v11: 확대 배율(100~200%) — 기본 fit(한눈에/꼭 채우기) 위에 곱해져 더 크게 볼 수 있다(악보별 저장)
  $id('zoomSlider').addEventListener('input', (e) => {
    const ent = currentEntry(); if (!ent) return;
    if (S.adjMode === 'doc') clearPageOverrides(ent.score);
    const v = clamp(parseInt(e.target.value, 10) || 100, 100, 200);
    $id('zoomVal').textContent = v + '%';
    setScoreZoom(ent.score, v / 100, { live: true, render: 260 });
    if (S.adjMode === 'doc') {
      const sv = Math.round(docSizeOf(ent.score));
      const ss = $id('sizeSlider'); if (ss) ss.value = String(sv);
      const sl = $id('sizeVal'); if (sl) sl.textContent = sizeLabel(ent.score, ent.p, sv);
    }
  });
  $id('zoomSlider').addEventListener('change', () => { const ent = currentEntry(); if (!ent) return; saveScoreRecord(ent.score, true); scheduleRender(30); });
  // v14: 여백 자동 맞추기 — 문서 전체(또는 현재 쪽)를 160%(음표 영역 + 안전 여백 0.8%)까지 한 번에 자동으로 당긴다
  //   대칭 크롭 모델에서는 160%가 '음표만 남기는' 최종 상자라 자동 = 160% (패드는 자동 0.8%).
  $id('btnAutoCrop').addEventListener('click', async () => {
    const cur = currentEntry(); if (!cur) return;
    const tgt = adjTargetEntry(); const ent = tgt ? tgt.ent : cur; const sc = ent.score;
    if (S.adjMode === 'page') {
      if (!sc.pageSize) sc.pageSize = {};
      sc.pageSize[ent.p] = SIZE_CROP;
      if (!sc.pageAuto) sc.pageAuto = {};
      sc.pageAuto[ent.p] = true;
    } else {
      sc.crop = SIZE_CROP; sc.cropAuto = true;
      delete sc.pageSize; delete sc.pageAuto;
    }
    syncAdjustUI();
    toast('여백을 자동으로 맞추는 중…', 1100);
    await ensureInkBoxesForStage();
    applyLiveCrop(sc.id);
    saveScoreRecord(sc, true);
    scheduleRender(20);
    syncAdjustUI();
    toast(S.adjMode === 'page' ? '이 쪽 여백을 자동으로 맞췄어요 — 글자·라벨은 안 잘리게 여유를 남겼어요' : '여백을 자동으로 맞췄어요 — 위·아래·좌·우·가운데 여백이 함께 줄어 음표가 화면을 채워요', 1800);
  });
  $id('chkZoomLock').addEventListener('change', (e) => {
    S.zoomLock = !!e.target.checked;
    try { localStorage.setItem('ts_zoomlock', S.zoomLock ? '1' : '0'); } catch (err) {}
    if (S.zoomLock) pinch = null;
    const hint = $id('zoomLockHint'); if (hint) hint.textContent = S.zoomLock ? '켜면 손이 스쳐도 배율은 고정 — 두 손가락으로 잠깐 확대(오므리면 원래대로)만 돼요' : '끄면 두 손가락으로 자유롭게 확대 배율을 바꿀 수 있어요';
    requestAnimationFrame(layoutPop);
    toast(S.zoomLock ? '확대 잠금 켜짐 — 배율이 고정돼요' : '확대 잠금 꺼짐 — 두 손가락으로 확대할 수 있어요', 1800);
  });

  /* ---------- 페이지 팝오버 ---------- */
  $$('#pageSeg .seg-btn').forEach((b) => b.addEventListener('click', () => setPageSeg(b.dataset.pg)));
  $$('#popPage .pg-tile[data-layout]').forEach((b) => b.addEventListener('click', () => {
    const l = b.dataset.layout;
    if (l === 'double') { S.layout = 'single'; S.double = true; }
    else if (l === 'single') { S.layout = 'single'; S.double = false; }
    else { S.layout = l; S.double = false; }
    localStorage.setItem('ts_layout', S.layout); localStorage.setItem('ts_double', S.double ? '1' : '0');
    renderStage();
  }));
  $$('#popPage .pg-tile[data-anim]').forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.anim;
    if (a === 'half') { S.layout = 'half'; S.double = false; S.anim = 'stack'; localStorage.setItem('ts_layout', 'half'); localStorage.setItem('ts_double', '0'); renderStage(); return; }
    S.anim = a; localStorage.setItem('ts_anim', S.anim);
    if (S.layout === 'half') { S.layout = 'single'; localStorage.setItem('ts_layout', 'single'); renderStage(); } else updateChrome();
  }));
  $id('chkDouble').addEventListener('change', (e) => {
    S.double = e.target.checked; localStorage.setItem('ts_double', S.double ? '1' : '0');
    if (S.double && S.layout !== 'single') { S.layout = 'single'; localStorage.setItem('ts_layout', 'single'); }
    renderStage();
  });

  /* ---------- 서랍 ---------- */
  $id('btnDrawerClose').addEventListener('click', closeDrawer);
  $id('drawerBackdrop').addEventListener('click', closeDrawer);
  $$('.drawer-seg .seg-btn').forEach((b) => b.addEventListener('click', () => setDrawerTab(b.dataset.dtab)));
  $id('btnSettings').addEventListener('click', () => openSettings('main'));
  $id('btnTagFilter').addEventListener('click', () => { S.lib.tagBar = !S.lib.tagBar; renderLibrary(); });
  $id('btnSearchToggle').addEventListener('click', () => {
    S.lib.searchOpen = !S.lib.searchOpen; renderLibrary();
    if (S.lib.searchOpen) setTimeout(() => $id('searchInput').focus(), 40); else { S.lib.q = ''; $id('searchInput').value = ''; renderLibrary(); }
  });
  $id('searchInput').addEventListener('input', (e) => { S.lib.q = e.target.value; renderLibrary(); });
  $id('btnSelectMode').addEventListener('click', () => { if (S.lib.selecting) exitSelect(); else enterSelect(); });
  $id('btnSortMore').addEventListener('click', toggleSortPop);
  $$('#popSort .sort-opt').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.sort) { S.lib.sort = b.dataset.sort; localStorage.setItem('ts_sort', S.lib.sort); }
    if (b.dataset.vm) { S.lib.view = b.dataset.vm; localStorage.setItem('ts_view', S.lib.view); }
    syncSortPop(); renderLibrary();
  }));
  $id('btnSelClose').addEventListener('click', exitSelect);
  $id('btnSelAll').addEventListener('click', () => {
    const vis = filteredScores(); const all = vis.length > 0 && vis.every((s) => S.lib.sel.has(s.id));
    S.lib.sel.clear(); if (!all) vis.forEach((s) => S.lib.sel.add(s.id)); renderLibrary();
  });
  $$('#selectActions [data-sact]').forEach((b) => b.addEventListener('click', () => selectionAction(b.dataset.sact)));

  /* ---------- 곡목록 ---------- */
  $id('setlistSearch').addEventListener('input', (e) => { S.lib.listQ = e.target.value; renderSetlists(); });
  $id('btnSetlistEdit').addEventListener('click', () => { S.lib.listEdit = !S.lib.listEdit; renderSetlists(); });
  $id('btnNewSetlist').addEventListener('click', createNewSetlist);
  $$('.sl-h').forEach((h) => h.addEventListener('click', () => { S.lib.listSort = h.dataset.ssort; renderSetlists(); }));
  $id('btnSetlistPlay').addEventListener('click', () => { const sl = S.setlists.find((s) => s.id === currentSetlistId); if (sl) openSetlistTab(sl); });
  $id('btnSetlistAdd').addEventListener('click', openPickScoreForSetlist);
  $id('btnSetlistRename').addEventListener('click', async () => {
    const sl = S.setlists.find((s) => s.id === currentSetlistId); if (!sl) return;
    const n = await promptAsk('곡목록 이름', '새 이름', sl.name); if (!n || !n.trim()) return;
    sl.name = n.trim(); sl.updatedAt = Date.now(); await dbPut('setlists', sl); $id('setlistTitle').textContent = sl.name; renderSetlists(); renderTabs();
  });
  $id('btnSetlistDelete').addEventListener('click', async () => {
    const sl = S.setlists.find((s) => s.id === currentSetlistId); if (!sl) return;
    const ok = await confirmAsk('곡목록 삭제', `「${sl.name}」 곡목록을 삭제할까요? (악보는 그대로 남아요)`, '삭제'); if (!ok) return;
    await dbDel('setlists', sl.id); S.setlists = S.setlists.filter((s) => s.id !== sl.id); pruneTabs(); renderTabs(); renderSetlists(); if (S.drawerOpen) renderLibrary();
  });
  $id('bulkCat').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (!c) return; bulkCatVal = c.dataset.cat; $$('#bulkCat .chip').forEach((x) => x.classList.toggle('on', x === c)); });
  $id('btnBulkApply').addEventListener('click', applyBulk);
  $id('btnBulkCancel').addEventListener('click', () => { closeModal(); if (S.lib.selecting) exitSelect(); });
  $id('btnNewSetAdd').addEventListener('click', createNewSetFromSel);

  /* ---------- 다운로드 타일 ---------- */
  $id('tileImslp').addEventListener('click', () => { hidePop(); openModal('modalImslp'); imslpRenderChips(); imslpUpdateLinks(); runImslpSearch(); setTimeout(() => { try { $id('imslpQ').focus(); } catch (e) {} }, 100); });
  $id('tileImport').addEventListener('click', () => $id('fileInput').click());
  $id('tileCamera').addEventListener('click', () => $id('cameraInput').click());
  $id('tileBlank').addEventListener('click', () => createBlankStaff(2));
  $id('fileInput').addEventListener('change', async (e) => { const fl = Array.from(e.target.files || []); e.target.value = ''; await prepareImportFiles(fl); });
  $id('cameraInput').addEventListener('change', async (e) => { const fl = Array.from(e.target.files || []); e.target.value = ''; await prepareCameraFiles(fl); });

  /* ---------- 악보 저장 모달 (제목 · 분류 · 작곡가) ---------- */
  $id('saveOk').addEventListener('click', doSaveScore);
  $id('saveCancel').addEventListener('click', closeModal);
  $id('saveClose').addEventListener('click', closeModal);
  $id('saveCats').addEventListener('click', (e) => {
    const c = e.target.closest('.chip'); if (!c || !savePlan) return;
    savePlan.category = c.dataset.cat; $$('#saveCats .chip').forEach((x) => x.classList.toggle('on', x === c));
  });
  const saveEnter = (e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); doSaveScore(); } };
  $id('saveFields').addEventListener('keydown', saveEnter);
  $id('saveComposer').addEventListener('keydown', saveEnter);

  /* ---------- 서랍 하단 4아이콘 ---------- */
  $id('footMetro').addEventListener('click', () => openTools('metro'));
  $id('footTimer').addEventListener('click', () => openTools('timer'));
  $id('footTuner').addEventListener('click', () => { openTools('tuner'); if (!$id('toneRow').children.length) buildToneButtons(); });
  $id('footKeys').addEventListener('click', () => { openModal('modalKeys'); if (!$id('keysWrap').children.length) buildKeys(); });

  /* ---------- 설정 ---------- */
  $$('#modalSettings [data-setclose]').forEach((b) => b.addEventListener('click', closeSettings));
  $id('setBack').addEventListener('click', () => showSetView('main'));
  $id('rowSync').addEventListener('click', () => toast('악보와 설정은 이 기기에만 저장돼요. 페이지 넘기기 동기화는 다른 기기와 연결하지 않아요', 2400));
  $id('rowPedal').addEventListener('click', () => showSetView('pedal'));
  $id('rowDetail').addEventListener('click', () => showSetView('detail'));
  $id('rowTrash').addEventListener('click', () => showSetView('trash'));
  $id('rowBackup').addEventListener('click', () => { showSetView('backup'); syncDetailUI(); });
  $id('rowGuide').addEventListener('click', () => showSetView('guide'));
  $id('rowAbout').addEventListener('click', () => showSetView('about'));
  $$('#themeRow .chip').forEach((c) => c.addEventListener('click', () => { S.theme = c.dataset.theme; localStorage.setItem('ts_theme', S.theme); applyTheme(); applyStagePaper(); $$('#themeRow .chip').forEach((x) => x.classList.toggle('on', x === c)); }));
  $id('chkPenOnly').addEventListener('change', (e) => { S.penOnly = e.target.checked; localStorage.setItem('ts_penonly', S.penOnly ? '1' : '0'); toast(S.penOnly ? 'S펜 전용 모드: 펜으로만 필기해요' : '손가락으로도 필기할 수 있어요', 1800); syncInkTools(); });
  $id('chkAwake').addEventListener('change', (e) => { S.awake = e.target.checked; localStorage.setItem('ts_awake', S.awake ? '1' : '0'); if (S.awake) requestWake(); else releaseWake(); });
  $id('chkGesture2').addEventListener('change', (e) => { S.gesture = e.target.checked; localStorage.setItem('ts_gesture', S.gesture ? '1' : '0'); $id('chkGesture').checked = S.gesture; });
  $id('btnTrashEmpty').addEventListener('click', async () => {
    const list = S.scores.filter((s) => s.deletedAt); if (!list.length) return;
    const ok = await confirmAsk('휴지통 비우기', `휴지통의 ${list.length}권을 완전히 지울까요? 되돌릴 수 없어요.`, '비우기'); if (!ok) return;
    for (const sc of list) await purgeScore(sc.id);
    await loadScores(); renderTrash(); renderLibrary(); toast('휴지통을 비웠어요');
  });
  $id('btnExportJson').addEventListener('click', exportJsonDownload);
  $id('btnShareBackup').addEventListener('click', shareBackup);
  $id('btnRestoreJson').addEventListener('click', () => $id('jsonInput').click());
  $id('jsonInput').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) await restoreBackupFile(f); });
  $id('btnExportPng').addEventListener('click', async () => {
    const ent = currentEntry(); if (!ent) { toast('먼저 악보를 여세요'); return; }
    toast('이미지 만드는 중…');
    const c = await composePageCanvas(ent, 1600); const blob = await canvasToBlob(c, 'image/png');
    downloadBlob(blob, `트리니티스코어_${safeName(ent.score.title)}_p${ent.p + 1}.png`); toast('PNG로 저장했어요');
  });

  /* ---------- 페달 ---------- */
  $id('btnLearnPrev').addEventListener('click', () => { pedalLearn = 'prev'; updatePedalUI(); });
  $id('btnLearnNext').addEventListener('click', () => { pedalLearn = 'next'; updatePedalUI(); });
  $id('btnPedalReset').addEventListener('click', () => { pedal = Object.assign({}, PEDAL_DEFAULT, { debounce: pedal.debounce }); savePedal(); updatePedalUI(); toast('기본 키 매핑으로 되돌렸어요'); });
  $id('pedalDebounce').addEventListener('input', (e) => { pedal.debounce = parseInt(e.target.value, 10); savePedal(); $id('pedalDebounceVal').textContent = pedal.debounce + 'ms'; });
  $id('pedalHalfSync').addEventListener('change', (e) => { pedal.halfSync = e.target.checked; savePedal(); });
  $id('testPrevBtn').addEventListener('click', () => { if (S.entries.length) pedalTrigger('prev', null, true); else logPedal(null, '◀ 이전 테스트', 'prev'); });
  $id('testNextBtn').addEventListener('click', () => { if (S.entries.length) pedalTrigger('next', null, true); else logPedal(null, '다음 테스트 ▶', 'next'); });
  $id('testClearBtn').addEventListener('click', () => { pedalLog = []; renderPedalLog(); $id('pedalLast').textContent = '아직 신호 없음'; $id('pedalLast').classList.remove('hit'); });
  $id('btnBle').addEventListener('click', bleSearch);

  /* ---------- 정보 시트 ---------- */
  $id('infoClose').addEventListener('click', () => { if (infoEditing) toggleInfoEdit(); else closeModal(); });
  $id('infoEdit').addEventListener('click', toggleInfoEdit);
  $id('infoCover').addEventListener('click', () => $id('coverInput').click());
  $id('coverInput').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) await onCoverFile(f); });
  $id('btnCoverAuto').addEventListener('click', () => setCoverMode('auto'));
  $id('btnCoverThumb').addEventListener('click', () => setCoverMode('thumb'));
  $id('btnCoverImg').addEventListener('click', () => $id('coverInput').click());
  $id('infoTagInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); infoAddTag(); } });
  $id('infoMore').addEventListener('click', () => $id('infoMoreRow').classList.toggle('hidden'));
  $id('infoShare').addEventListener('click', sharePagePng);
  $id('infoEmail').addEventListener('click', shareEmail);
  $id('infoPrint').addEventListener('click', printPage);
  $id('btnSharePagePng').addEventListener('click', sharePagePng);
  $id('btnSharePdf').addEventListener('click', sharePdf);
  $id('btnShareEmail').addEventListener('click', shareEmail);
  $id('btnShareJson').addEventListener('click', shareBackup);

  /* ---------- 확인 · 입력 대화상자 ---------- */
  $id('confirmOk').addEventListener('click', () => settleConfirm(true));
  $id('confirmCancel').addEventListener('click', () => settleConfirm(false));
  $id('promptOk').addEventListener('click', () => settlePrompt(true));
  $id('promptCancel').addEventListener('click', () => settlePrompt(false));
  $id('promptClose').addEventListener('click', () => settlePrompt(false));
  $id('promptInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); settlePrompt(true); } if (e.key === 'Escape') settlePrompt(false); });

  /* ---------- 공통 시트 닫기 ---------- */
  $id('modalBackdrop').addEventListener('click', (e) => { if (e.target === $id('modalBackdrop')) { if (confirmResolve) settleConfirm(false); else if (promptResolve) settlePrompt(false); else closeModal(); } });
  $$('[data-close]').forEach((b) => b.addEventListener('click', closeModal));
  // 곡목록에 악보 추가를 닫으면 곡목록 상세로 돌아가기
  const pickClose = $('#modalPickScore [data-close]'); if (pickClose) pickClose.addEventListener('click', () => { if (currentSetlistId) { renderSetlistItems(); openModal('modalSetlist'); } });

  /* ---------- IMSLP ---------- */
  $id('imslpQ').addEventListener('input', () => { imslpUpdateLinks(); clearTimeout(imslpTimer); imslpTimer = setTimeout(() => runImslpSearch(), 650); });
  $id('imslpQ').addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(imslpTimer); runImslpSearch(); } });
  $id('imslpInst').addEventListener('change', () => { imslpRenderChips(); imslpUpdateLinks(); runImslpSearch(); });
  $id('btnImslpGo').addEventListener('click', () => { clearTimeout(imslpTimer); runImslpSearch(); });
  $id('btnImslpAdd').addEventListener('click', () => { closeModal(); $id('fileInput').click(); });

  /* ---------- 연습 도구 ---------- */
  $id('metroToggle').addEventListener('click', () => metro.playing ? metroStop() : metroStart());
  $id('miniPlay').addEventListener('click', () => metro.playing ? metroStop() : metroStart());
  ['bpmSlider', 'miniBpmSlider'].forEach((id) => $id(id).addEventListener('input', (e) => setBpm(parseInt(e.target.value, 10))));
  ['bpmMinus', 'miniMinus'].forEach((id) => $id(id).addEventListener('click', () => setBpm(metro.bpm - 5)));
  ['bpmPlus', 'miniPlus'].forEach((id) => $id(id).addEventListener('click', () => setBpm(metro.bpm + 5)));
  ['bpmTap', 'miniTap'].forEach((id) => $id(id).addEventListener('click', tapTempo));
  ['beatSel', 'miniBeat'].forEach((id) => $id(id).addEventListener('change', (e) => { metro.beats = parseInt(e.target.value, 10); syncMetroUI(); $('#miniBeat').value = String(metro.beats); }));
  ['metroVol', 'miniVol'].forEach((id) => $id(id).addEventListener('input', (e) => { metro.vol = parseInt(e.target.value, 10) / 100; syncMetroUI(); }));
  $id('tunerBase').addEventListener('change', (e) => { const n = tune.name; tune.base = parseInt(e.target.value, 10); const prev = TUNE_NOTES.find((x) => x.name === n); stopTone(); buildToneButtons(); if (prev) toggleTone(prev); });
  $id('toneVol').addEventListener('input', (e) => { tune.vol = parseInt(e.target.value, 10) / 100; if (tune.gain && audioCtx) tune.gain.gain.setTargetAtTime(Math.max(0.0001, tune.vol * 0.6), audioCtx.currentTime, 0.05); });
  $id('timerToggle').addEventListener('click', timerToggle);
  $id('timerReset').addEventListener('click', timerReset);
  $id('recToggle').addEventListener('click', recToggle);
  $id('recSave').addEventListener('click', recSave);

  /* ---------- 창 크기 ---------- */
  let rz = null;
  const onRz = () => { clearTimeout(rz); rz = setTimeout(() => { metrics(); if (S.entries.length) renderStage(); else { positionKnob(); } }, 150); };
  window.addEventListener('resize', onRz); window.addEventListener('orientationchange', () => setTimeout(onRz, 250));
  if (window.ResizeObserver) { try { new ResizeObserver(onRz).observe($id('stage')); } catch (e) {} }
  window.addEventListener('pagehide', () => { for (const key of annCache.keys()) flushAnn(key); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') for (const key of annCache.keys()) flushAnn(key); });
}

/* ==========================================================================
   v14 — 눈 윙크 페이지 넘김 (MediaPipe FaceLandmarker · 기기 안에서만)
   · 기본 OFF. 사용자가 '제스처 → 윙크로 페이지 넘기기' 스위치를 켤 때만
     카메라 권한을 묻고 MediaPipe(CDN WASM·모델)를 내려받는다 → 평소 로딩·배터리 영향 0.
   · 영상은 어디에도 전송하지 않는다: getUserMedia → <video> → FaceLandmarker.detectForVideo()
     로 이 기기 안에서만 eyeBlinkLeft / eyeBlinkRight blendshape 점수를 읽는다.
   · 오른쪽 눈 윙크 = 다음 쪽(stepDir(1)), 왼쪽 눈 윙크 = 이전 쪽(stepDir(-1)).
     '카메라 좌우 반전(거울 모드, 기본 켜짐)'을 끄면 좌우가 바뀐다.
   · 판정 로직은 evalWink() 순수 함수로 분리해 단위 테스트한다.
   · 스위치를 끄거나 앱이 백그라운드로 가면(visibilitychange) 스트림 트랙을 즉시 stop().
   · 카메라 거부·미지원·CDN 차단·헤드리스 환경에서도 예외를 밖으로 던지지 않고 안내 문구만 보여 준다.
   ========================================================================== */
const WINK_LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const WINK_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const WINK_DEF = { thresh: 0.57, openThresh: 0.32, holdMs: 280, cooldownMs: 900, swap: false };
function winkThreshFromSens(v) { return Math.round(clamp(0.9 - 0.006 * (Number(v) || 55), 0.25, 0.85) * 1000) / 1000; }
function winkSensLabel(v) { v = Number(v) || 55; return v < 38 ? '둔감' : v < 68 ? '보통' : '예민'; }
function winkNewState() { return { side: null, since: 0, lastFire: -1e9, fired: false }; }

/* 윙크 판정 순수 함수 — '한쪽 눈만' 감았을 때만 윙크로 본다.
   · leftBlink/rightBlink: MediaPipe eyeBlinkLeft / eyeBlinkRight 점수(0..1)
   · opts: { thresh(감은 눈 최소), openThresh(반대쪽 눈이 이 미만이어야 '열림'), holdMs(유지 시간),
             cooldownMs(발화 뒤 잠금), swap(좌우 반전), state(테스트용 상태 객체) }
   · 양눈 깜빡임(둘 다 감김)·애매하게 반쯤 감은 상태는 null → 0(무시)
   · 같은 윙크는 holdMs 이상 유지되면 딱 한 번 발화(1 = 다음 쪽, -1 = 이전 쪽); 눈이 풀려야 다시 무장
   · 발화 뒤 cooldownMs 안에 감은 눈은 통째로 무시(나중에 뒤늦게 넘어가지 않게 소모) */
function evalWink(leftBlink, rightBlink, nowMs, opts) {
  const o = Object.assign({}, WINK_DEF, opts || {});
  const st = (opts && opts.state) || (evalWink._st || (evalWink._st = winkNewState()));
  const L = Number(leftBlink) || 0, R = Number(rightBlink) || 0;
  const t = Number(nowMs) || 0;
  const leftOnly = L >= o.thresh && R < o.openThresh;
  const rightOnly = R >= o.thresh && L < o.openThresh;
  const side = leftOnly ? 'L' : rightOnly ? 'R' : null;
  if (!side) { st.side = null; st.since = 0; st.fired = false; return 0; }   // 양눈 깜빡임/열림 → 무장 해제
  if (st.side !== side) { st.side = side; st.since = t; st.fired = false; }  // 새 윙크 시작
  if (st.fired) return 0;
  if (t - st.since < o.holdMs) return 0;                                    // 유지 시간 부족
  if (t - st.lastFire < o.cooldownMs) { st.fired = true; return 0; }          // 쿨다운 중 → 이 윙크는 무시
  st.fired = true; st.lastFire = t;
  const nextSide = o.swap ? 'L' : 'R';
  return side === nextSide ? 1 : -1;
}

const WINK = {
  on: false, mirror: true, holdMs: 280, sens: 55,           // 설계상 'on' 은 항상 꺼진 상태로 시작(카메라는 스위치를 켤 때만)
  stream: null, landmarker: null, raf: 0, starting: false, resume: false,
  status: 'off', msg: '', lastDetect: 0, warned: false, state: winkNewState(), _origErr: null, _origWarn: null,
};
/* MediaPipe(Emscripten)는 라이브러리 내부 안내문을 console.error 로 찍는다(예: 'INFO: Created TensorFlow Lite XNNPACK delegate for CPU.').
   앱 오류가 아니므로 윙크가 켜져 있는 동안에만 이 라이브러리 계열 문구를 경고로 낮춰 조용히 흘려보낸다 — 그 밖의 오류는 그대로 통과. */
const WINK_MP_BENIGN = /FaceBlendshapesGraph|face_landmarker|gl_context|XNNPACK|TensorFlow Lite|OpenGL error checking|GL Driver Message|GPU stall|vision_wasm|landmarker_graph/i;
function winkQuietOn() {
  if (WINK._origErr) return;
  const oe = console.error, ow = console.warn;
  WINK._origErr = oe; WINK._origWarn = ow;
  console.error = function (...a) {
    let t = ''; try { t = a.map(String).join(' '); } catch (e) {}
    if (WINK_MP_BENIGN.test(t)) { try { ow.apply(console, ['[mediapipe]', ...a]); } catch (e) {} return; }
    return oe.apply(console, a);
  };
  console.warn = function (...a) {
    let t = ''; try { t = a.map(String).join(' '); } catch (e) {}
    if (WINK_MP_BENIGN.test(t)) return;
    return ow.apply(console, a);
  };
}
function winkQuietOff() {
  if (!WINK._origErr) return;
  console.error = WINK._origErr; console.warn = WINK._origWarn;
  WINK._origErr = null; WINK._origWarn = null;
}
let winkMod = null;

function winkSetStatus(kind, text) {
  WINK.status = kind; WINK.msg = text || '';
  const dot = $id('winkDot'), tx = $id('winkStatus');
  if (dot) { dot.classList.toggle('on', kind === 'on'); dot.classList.toggle('loading', kind === 'loading'); dot.classList.toggle('err', kind === 'err'); }
  if (tx) tx.textContent = text || '';
  $id('viewer')?.classList.toggle('wink-on', kind === 'on' || kind === 'loading');
}
function winkApplyUI() {
  const showing = !!(WINK.on || WINK.status === 'err');
  const body = $id('winkBody'); if (body) body.classList.toggle('hidden', !showing);
  const chk = $id('chkWink'); if (chk) chk.checked = !!WINK.on;
  const h = $id('winkHold'); if (h) h.value = String(WINK.holdMs);
  const hv = $id('winkHoldVal'); if (hv) hv.textContent = WINK.holdMs + 'ms';
  const s = $id('winkSens'); if (s) s.value = String(WINK.sens);
  const sv = $id('winkSensVal'); if (sv) sv.textContent = winkSensLabel(WINK.sens);
  const m = $id('chkWinkMirror'); if (m) m.checked = !!WINK.mirror;
  const v = $id('winkVideo'); if (v) v.classList.toggle('nomirror', !WINK.mirror);
  if (!WINK.on && WINK.status !== 'err') { WINK.status = 'off'; WINK.msg = ''; winkSetStatus('off', '카메라 꺼짐'); }
}
function winkErrMessage(err) {
  const s = [err && err.name, err && err.message, String(err || '')].filter(Boolean).join(' ');
  if (/NotAllowedError|Permission|denied/i.test(s)) return '카메라 권한이 거부됐어요 — 주소창의 카메라 아이콘(또는 기기 설정 > 이 브라우저 > 카메라)에서 허용해 주세요';
  if (/NotFoundError|DevicesNotFound|OverconstrainedError/i.test(s)) return '카메라를 찾지 못했어요 — 이 기기에 전면 카메라가 있는지 확인해 주세요';
  if (/NotReadableError|TrackStart|AbortError/i.test(s)) return '카메라가 다른 앱에서 쓰이고 있어요 — 잠시 후 다시 켜 주세요';
  if (/SecurityError|insecure/i.test(s)) return '보안 연결(HTTPS)에서만 카메라를 쓸 수 있어요';
  if (/fetch|import|network|dynamically|module|Load|Failed to/i.test(s)) return '눈 인식 모듈을 불러오지 못했어요 — 인터넷 연결을 확인한 뒤 다시 켜 주세요';
  return '윙크 인식을 시작하지 못했어요 — 잠시 후 다시 시도해 주세요';
}
function winkStopTracks() {
  if (WINK.raf) { try { cancelAnimationFrame(WINK.raf); } catch (e) {} WINK.raf = 0; }
  if (WINK.stream) { try { WINK.stream.getTracks().forEach((t) => t.stop()); } catch (e) {} WINK.stream = null; }
  const v = $id('winkVideo'); if (v) { try { v.pause(); } catch (e) {} v.srcObject = null; }
  WINK.lastDetect = 0;
}
function winkFail(msg) {
  winkStopTracks(); winkQuietOff();
  WINK.on = false; WINK.resume = false;
  winkSetStatus('err', msg);
  winkApplyUI();
  try { toast(msg, 3600); } catch (e) {}
  try { requestAnimationFrame(layoutPop); } catch (e) {}
}
async function winkLoadLandmarker() {
  if (WINK.landmarker) return WINK.landmarker;
  if (!winkMod) winkMod = await import(WINK_LIB + '/vision_bundle.mjs');
  if (!winkMod || !winkMod.FilesetResolver || !winkMod.FaceLandmarker) throw new Error('FaceLandmarker module unavailable');
  const fileset = await winkMod.FilesetResolver.forVisionTasks(WINK_LIB + '/wasm');
  const mk = (delegate) => winkMod.FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: WINK_MODEL, delegate },
    outputFaceBlendshapes: true, runningMode: 'VIDEO', numFaces: 1,
  });
  try { WINK.landmarker = await mk('GPU'); }
  catch (e1) { WINK.landmarker = await mk('CPU'); }   // GPU 없는 기기·헤드리스는 CPU로
  return WINK.landmarker;
}
async function winkEnable() {
  if (WINK.starting) return;
  WINK.starting = true;
  winkQuietOn();
  try {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') { winkFail('이 브라우저에서는 카메라를 쓸 수 없어요'); return; }
    winkSetStatus('loading', '카메라 준비 중…');
    if (!WINK.stream) {
      WINK.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } }, audio: false });
      const v = $id('winkVideo');
      if (v) { v.srcObject = WINK.stream; v.muted = true; v.playsInline = true; try { await v.play(); } catch (e) {} }
    }
    if (!WINK.on) { winkStopTracks(); return; }     // 카메라 준비 중에 사용자가 스위치를 꺼 버린 경우
    winkSetStatus('loading', '눈 인식 준비 중…');
    await winkLoadLandmarker();
    if (!WINK.on) { winkStopTracks(); return; }
    WINK.state = winkNewState();
    WINK.warned = false;
    winkSetStatus('on', '윙크를 기다리는 중');
    winkLoop();
  } catch (err) {
    winkFail(winkErrMessage(err));
  } finally {
    WINK.starting = false;
    try { if (openPopId === 'popGesture') requestAnimationFrame(layoutPop); } catch (e) {}
  }
}
function winkDisable() {
  WINK.on = false; WINK.resume = false;
  winkStopTracks();
  if (WINK.landmarker) { try { WINK.landmarker.close && WINK.landmarker.close(); } catch (e) {} WINK.landmarker = null; }
  winkQuietOff();
  winkSetStatus('off', '카메라 꺼짐');
  winkApplyUI();
  try { if (openPopId === 'popGesture') requestAnimationFrame(layoutPop); } catch (e) {}
}
function winkFire(dir) {
  if (!S.entries.length) return;
  if (dir > 0) { if (S.idx >= S.entries.length - 1) { toast('😉 마지막 쪽이에요', 900); return; } stepDir(1); toast('😉 다음 쪽', 800); }
  else { if (S.idx <= 0) { toast('😉 첫 쪽이에요', 900); return; } stepDir(-1); toast('😉 이전 쪽', 800); }
}
function winkLoop() {
  const tick = () => {
    WINK.raf = 0;
    if (!WINK.on || !WINK.landmarker) return;
    const v = $id('winkVideo');
    if (!v) return;
    WINK.raf = requestAnimationFrame(tick);
    try {
      if (v.readyState < 2 || !v.videoWidth) return;
      const now = performance.now();
      if (now - WINK.lastDetect < 55) return;                 // 초당 ~18회면 충분(배터리 절약)
      WINK.lastDetect = now;
      const res = WINK.landmarker.detectForVideo(v, now);
      const cats = res && res.faceBlendshapes && res.faceBlendshapes[0] && res.faceBlendshapes[0].categories;
      if (!cats) { evalWink(0, 0, now, { state: WINK.state }); return; }   // 얼굴이 안 보이면 윙크 해제
      let lb = 0, rb = 0;
      for (const c of cats) { if (c.categoryName === 'eyeBlinkLeft') lb = c.score; else if (c.categoryName === 'eyeBlinkRight') rb = c.score; }
      const r = evalWink(lb, rb, now, { thresh: winkThreshFromSens(WINK.sens), holdMs: WINK.holdMs, cooldownMs: 900, swap: !WINK.mirror, state: WINK.state });
      if (r) winkFire(r);
    } catch (e) {
      if (!WINK.warned) { WINK.warned = true; console.warn('wink detect skipped', e); }
    }
  };
  if (WINK.raf) { try { cancelAnimationFrame(WINK.raf); } catch (e) {} }
  WINK.raf = requestAnimationFrame(tick);
}
function winkInit() {
  WINK.mirror = localStorage.getItem('ts_wink_mirror') !== '0';
  WINK.holdMs = clamp(parseInt(localStorage.getItem('ts_wink_hold'), 10) || 280, 150, 600);
  WINK.sens = clamp(parseInt(localStorage.getItem('ts_wink_sens'), 10) || 55, 20, 85);
  WINK.on = false;            // v14: 앱을 열 때는 항상 OFF — 스위치를 켤 때만 카메라 권한을 묻는다
  WINK.status = 'off'; WINK.msg = '';
  winkApplyUI();
}
function winkWire() {
  $id('chkWink')?.addEventListener('change', (e) => {
    if (e.target.checked) { WINK.on = true; WINK.status = 'loading'; winkSetStatus('loading', '카메라 준비 중…'); winkApplyUI(); requestAnimationFrame(layoutPop); winkEnable(); }
    else winkDisable();
  });
  $id('chkWinkMirror')?.addEventListener('change', (e) => {
    WINK.mirror = !!e.target.checked;
    try { localStorage.setItem('ts_wink_mirror', WINK.mirror ? '1' : '0'); } catch (err) {}
    WINK.state = winkNewState();
    winkApplyUI();
    const hint = $id('winkHint');
    if (hint) hint.innerHTML = WINK.mirror
      ? '<b>오른쪽 눈</b>을 윙크하면 <b>다음 쪽</b>, <b>왼쪽 눈</b>을 윙크하면 <b>이전 쪽</b>으로 넘어가요. 두 눈을 함께 깜빡이면 넘어가지 않아요. 영상은 기기 밖으로 나가지 않고 아이폰·아이패드 안에서만 눈을 인식해요.'
      : '<b>왼쪽 눈</b>을 윙크하면 <b>다음 쪽</b>, <b>오른쪽 눈</b>을 윙크하면 <b>이전 쪽</b>으로 넘어가요(좌우 반전). 두 눈을 함께 깜빡이면 넘어가지 않아요.';
  });
  $id('winkHold')?.addEventListener('input', (e) => {
    WINK.holdMs = clamp(parseInt(e.target.value, 10) || 280, 150, 600);
    try { localStorage.setItem('ts_wink_hold', String(WINK.holdMs)); } catch (err) {}
    const hv = $id('winkHoldVal'); if (hv) hv.textContent = WINK.holdMs + 'ms';
    WINK.state = winkNewState();
  });
  $id('winkSens')?.addEventListener('input', (e) => {
    WINK.sens = clamp(parseInt(e.target.value, 10) || 55, 20, 85);
    try { localStorage.setItem('ts_wink_sens', String(WINK.sens)); } catch (err) {}
    const sv = $id('winkSensVal'); if (sv) sv.textContent = winkSensLabel(WINK.sens);
    WINK.state = winkNewState();
  });
  // 앱이 백그라운드로 가면 카메라 트랙을 즉시 stop(), 돌아오면(스위치가 켜져 있으면) 다시 시작
  document.addEventListener('visibilitychange', () => {
    try {
      if (document.visibilityState === 'hidden') {
        if (WINK.on && WINK.stream) { WINK.resume = true; winkStopTracks(); winkSetStatus('loading', '백그라운드 — 잠시 멈춤'); }
      } else if (WINK.resume && WINK.on) {
        WINK.resume = false; winkEnable();
      }
    } catch (e) {}
  });
  window.addEventListener('pagehide', () => { try { if (WINK.stream) { WINK.resume = false; winkStopTracks(); } } catch (e) {} });
}

/* ==========================================================================
   초기화
   ========================================================================== */
function registerSW() {
  if ('serviceWorker' in navigator) {
    const go = () => navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW register failed', e));
    if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
  }
}

async function init() {
  applyTheme();
  await openDB();
  await seedDemo();
  await loadScores();
  buildColorPicker(); buildInkModeDefaults(); updatePedalUI(); renderPedalLog(); syncMetroUI(); buildToneButtons(); renderTimer();
  loadTabsState(); pruneTabs();
  wireUI(); initDots(); wireStagePointer();
  winkInit(); winkWire();
  if (S.tabs.length === 0) {
    const recent = S.scores.filter((s) => !s.deletedAt).sort((a, b) => (b.lastOpenedAt || b.updatedAt || 0) - (a.lastOpenedAt || a.updatedAt || 0))[0];
    if (recent) { S.tabs.push({ id: uid(), scoreId: recent.id, page: 0, listId: null }); S.tabIdx = 0; recent.lastOpenedAt = Date.now(); dbPut('scores', recent).catch(() => {}); saveTabsState(); }
  }
  syncEntriesFromTab();
  metrics(); renderTabs(); await renderStage(); updateChrome();
  renderLibrary(); renderSetlists();
  /* v18: 공유 받기 — 서비스워커 인박스에 들어온 파일을 자동으로 가져오고 방금 받은 악보를 연다 */
  wireDropImport(); wireLaunchQueue();
  await processSharedInbox();
  /* 첫 화면: 악보가 있으면 바로 보여 주고, 서랍은 닫힌 상태 */
  registerSW();
}
function buildInkModeDefaults() {
  $id('bottomBar').classList.remove('hidden'); $id('inkBar').classList.add('hidden');
  $id('inkSwatchDot').style.background = S.color;
  updateSwatches(); syncInkTools();
}
Object.assign(window.TS, { evalWink, winkNewState, winkThreshFromSens, WINK, winkEnable, winkDisable, winkFire, targetBoxFor, pairTargetBoxes, boxForTarget, cropBoxFor, sizeLabel, pairCropAligned, stepDir, renderStage, measureInkBox, detectInkCore, inkBoxOf,
  TZ, tzActive, resetTempZoom, setInkBarMini, setInkMode, normalizeFromRect: normalizedFromRect, strokeWidthPx, INK_MIN_PX, handleInkTap, annCache, fsTopClear, FS_TOP_CLEAR, TZ_THRESH,
  processSharedInbox, autoImportSharedFiles, shareInboxTakeAll, SHARE_INBOX_DB });

init().catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;left:8px;bottom:8px;background:#fee;color:#900;padding:8px;border-radius:8px;z-index:999">초기화 오류: ${esc(e.message || e)}</div>`);
});
