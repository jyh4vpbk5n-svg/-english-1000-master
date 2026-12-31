/* ==========================================================================
   트리니티스코어 (TrinityScore) — 피아스코어형 악보 뷰어
   ========================================================================== */
'use strict';

/* ------------------------------ helpers ------------------------------ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DPR = () => Math.min(window.devicePixelRatio || 1, 2.5);
const APP_URL = 'https://jyh4vpbk5n-svg.github.io/-english-1000-master/score/';
const $id = (x) => document.getElementById(x);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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
function downloadBlob(blob, name) {
  const a = document.createElement('a'); const url = URL.createObjectURL(blob);
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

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

/* annotations cache: key `${scoreId}:${page}` -> {items:[], undo:[], redo:[]} */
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
const pdfSrcSeq = [];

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
/* createImageBitmap with fallback for older iPadOS Safari (HTMLImageElement) */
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
/* Render a page into the given canvas at pxW width (pxH from dims). */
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
function dropScoreCaches(scoreId) {
  if (pdfDocs.has(scoreId)) { pdfDocs.get(scoreId).then((d) => { try { d.destroy(); } catch (e) {} }).catch(() => {}); pdfDocs.delete(scoreId); }
  for (const k of Array.from(pdfPages.keys())) if (k.startsWith(scoreId + ':')) pdfPages.delete(k);
  for (const k of Array.from(imgBitmaps.keys())) if (k.startsWith(scoreId + ':')) { try { imgBitmaps.get(k).bmp.close(); } catch (e) {} imgBitmaps.delete(k); }
  for (const k of Array.from(annCache.keys())) if (k.startsWith(scoreId + ':')) annCache.delete(k);
}

/* ------------------------------ state ------------------------------ */
const COLORS = ['#111827', '#dc2626', '#2563eb', '#16a34a', '#ea580c', '#7c3aed'];
const STAMPS = [
  ['⊓', '다운보우'], ['∨', '업보우'], ['>', '악센트'], ['^', '마르카토'],
  ['♭', '플랫'], ['♯', '샤프'], ['♮', '내추럴'],
  ['p', '피아노'], ['mp', '메초피아노'], ['mf', '메초포르테'], ['f', '포르테'], ['ff', '포르티시모'],
  ['𝄐', '페르마타'], ["'", '숨표'], ['0', '운지 0'], ['1', '운지 1'], ['2', '운지 2'], ['3', '운지 3'], ['4', '운지 4'],
];
const CATS = ['첼로', '플루트', '피아노', '기타'];

const S = {
  screen: 'library',
  scores: [],
  cat: '전체', q: '',
  setlists: [],
  entries: [], idx: 0, playlist: null,
  viewMode: 'single', half: false, zoom: 1,
  tool: 'pen', penOnly: true, color: '#111827', size: 3, stampGlyph: '∨',
  uiHidden: false,
  awake: localStorage.getItem('ts_awake') !== '0',
  theme: localStorage.getItem('ts_theme') || 'white',
  layers: [],
};
window.TS = { S };

/* ------------------------------ library ------------------------------ */
function applyTheme() {
  document.body.className = 'theme-' + S.theme;
  const meta = $('meta[name=theme-color]');
  if (meta) meta.setAttribute('content', S.theme === 'dark' ? '#15171c' : S.theme === 'sepia' ? '#f1e8d2' : '#4f46e5');
}

async function loadScores() {
  S.scores = (await dbAll('scores')).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  S.setlists = (await dbAll('setlists')).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}

function renderLibrary() {
  const grid = $id('scoreGrid');
  grid.innerHTML = '';
  const list = S.scores.filter((s) => (S.cat === '전체' || s.category === S.cat) && (!S.q || s.title.toLowerCase().includes(S.q.toLowerCase())));
  $id('libEmpty').classList.toggle('hidden', list.length > 0);
  $id('libEmpty').innerHTML = S.scores.length === 0 ? '악보가 없습니다. <b>＋ 악보 추가</b>로 PDF·이미지 악보를 넣어 보세요.' : '조건에 맞는 악보가 없습니다.';
  for (const sc of list) {
    const card = document.createElement('div'); card.className = 'card-score'; card.dataset.id = sc.id;
    const bm = (sc.bookmarks || []).length;
    card.innerHTML = `
      <div class="thumb" title="열기">
        ${sc.thumb ? `<img src="${sc.thumb}" alt="">` : '<div style="color:#9aa1b2;font-weight:700">악보</div>'}
        <span class="badge">${esc(sc.category || '기타')}</span>
        ${sc.builtIn ? '<span class="badge demo">데모</span>' : ''}
      </div>
      <div class="info">
        <div class="title">${esc(sc.title)}</div>
        <div class="sub">${sc.pageCount}쪽${bm ? ` · ★ ${bm}` : ''}${sc.kind === 'pdf' ? ' · PDF' : ' · 이미지'}</div>
      </div>
      <div class="acts">
        <button data-act="rename" title="제목 바꾸기">✏️ 이름</button>
        <button data-act="cat" title="분류 바꾸기">📁 분류</button>
        <button data-act="set" title="세트리스트에 추가">＋ 세트</button>
        <button data-act="del" title="삭제">🗑</button>
      </div>`;
    card.querySelector('.thumb').addEventListener('click', () => openScore(sc, 0));
    card.querySelector('.info').addEventListener('click', () => openScore(sc, 0));
    card.querySelectorAll('.acts button').forEach((b) => b.addEventListener('click', async (e) => {
      e.stopPropagation();
      const act = b.dataset.act;
      if (act === 'rename') {
        const t = prompt('새 제목', sc.title); if (t && t.trim()) { sc.title = t.trim(); sc.updatedAt = Date.now(); await dbPut('scores', sc); renderLibrary(); }
      } else if (act === 'cat') {
        const next = CATS[(CATS.indexOf(sc.category) + 1) % CATS.length];
        sc.category = next; sc.updatedAt = Date.now(); await dbPut('scores', sc);
        toast(`분류를 「${next}」로 바꿨어요`); renderLibrary();
      } else if (act === 'set') {
        await addToSetlistFlow(sc);
      } else if (act === 'del') {
        if (!confirm(`「${sc.title}」 악보를 삭제할까요?\n(필기와 원본 파일이 함께 지워집니다)`)) return;
        await deleteScore(sc.id); toast('삭제했습니다'); renderLibrary();
      }
    }));
    grid.appendChild(card);
  }
  renderSetlistChips();
}

function renderSetlistChips() {
  const box = $id('setlistChips'); box.innerHTML = '';
  for (const sl of S.setlists) {
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = `♪ ${sl.name} (${sl.items.length})`;
    b.addEventListener('click', () => openSetlistModal(sl.id));
    box.appendChild(b);
  }
}

async function deleteScore(id) {
  const sc = S.scores.find((s) => s.id === id); const pc = sc ? sc.pageCount : 0;
  for (let i = 0; i < pc; i++) {
    await dbDel('files', id + ':' + i); await dbDel('annotations', id + ':' + i);
  }
  await dbDel('scores', id);
  for (const sl of S.setlists) if (sl.items.includes(id)) { sl.items = sl.items.filter((x) => x !== id); await dbPut('setlists', sl); }
  dropScoreCaches(id); S.scores = S.scores.filter((s) => s.id !== id);
}

/* ---- import ---- */
async function makeThumbFromCanvas(canvas) {
  const c = document.createElement('canvas'); const tw = 300; const th = Math.round(tw * canvas.height / canvas.width);
  c.width = tw; c.height = th; const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, tw, th);
  ctx.drawImage(canvas, 0, 0, tw, th);
  return c.toDataURL('image/jpeg', 0.72);
}
function defaultCategory() { return S.cat !== '전체' ? S.cat : '기타'; }

async function importPdf(file) {
  toast(`「${stripExt(file.name)}」 읽는 중…`, 6000);
  const buf = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  const n = doc.numPages; const dims = [];
  for (let i = 0; i < n; i++) { const pg = await doc.getPage(i + 1); const vp = pg.getViewport({ scale: 1 }); dims.push({ w: vp.width, h: vp.height }); }
  // thumbnail
  const pg1 = await doc.getPage(1); const vp1 = pg1.getViewport({ scale: 1 }); const scale = 320 / vp1.width;
  const vpt = pg1.getViewport({ scale });
  const tc = document.createElement('canvas'); tc.width = Math.round(vpt.width); tc.height = Math.round(vpt.height);
  const tctx = tc.getContext('2d'); tctx.fillStyle = '#fff'; tctx.fillRect(0, 0, tc.width, tc.height);
  await pg1.render({ canvasContext: tctx, viewport: vpt }).promise;
  const thumb = await makeThumbFromCanvas(tc);
  await doc.destroy();
  const score = {
    id: uid(), title: stripExt(file.name), category: defaultCategory(), kind: 'pdf', pageCount: n, pageDims: dims,
    thumb, bookmarks: [], createdAt: Date.now(), updatedAt: Date.now(),
  };
  await dbPut('scores', score);
  await dbPut('files', { key: score.id + ':0', scoreId: score.id, idx: 0, blob: file });
  return score;
}
async function importImages(files) {
  files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  toast(`이미지 ${files.length}장 가져오는 중…`, 4000);
  const dims = []; let firstCanvas = null;
  for (const f of files) {
    const bmp = await loadImageBlob(f); dims.push({ w: bmp.width, h: bmp.height });
    if (!firstCanvas) {
      const tw = 320, th = Math.round(tw * bmp.height / bmp.width);
      firstCanvas = document.createElement('canvas'); firstCanvas.width = tw; firstCanvas.height = th;
      firstCanvas.getContext('2d').drawImage(bmp, 0, 0, tw, th);
    }
    try { bmp.close(); } catch (e) {}
  }
  const thumb = await makeThumbFromCanvas(firstCanvas);
  const title = files.length > 1 ? `${stripExt(files[0].name)} 외 ${files.length - 1}장` : stripExt(files[0].name);
  const score = { id: uid(), title, category: defaultCategory(), kind: 'image', pageCount: files.length, pageDims: dims, thumb, bookmarks: [], createdAt: Date.now(), updatedAt: Date.now() };
  await dbPut('scores', score);
  for (let i = 0; i < files.length; i++) await dbPut('files', { key: score.id + ':' + i, scoreId: score.id, idx: i, blob: files[i] });
  return score;
}
async function importFiles(fileList) {
  const files = Array.from(fileList || []); if (!files.length) return;
  const pdfs = files.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
  const imgs = files.filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|bmp|gif)$/i.test(f.name));
  const added = [];
  try {
    for (const f of pdfs) added.push(await importPdf(f));
    if (imgs.length) { if (imgs.length > 1) toast(`이미지 ${imgs.length}장을 한 권으로 묶었어요`, 3000); added.push(await importImages(imgs)); }
  } catch (e) { console.error(e); toast('가져오기 실패: ' + (e && e.message ? e.message : e), 4000); }
  await loadScores(); renderLibrary();
  if (added.length) toast(`${added.length}권의 악보를 추가했어요 ✨`);
}

/* ---- demo seed ---- */
async function seedDemo() {
  try {
    const seeded = await dbGet('meta', 'seeded'); if (seeded) return;
    const existing = await dbAll('scores');
    if (existing.length === 0) {
      const dims = { w: 1240, h: 1754 }; const id = 'demo-ode';
      let thumb = null;
      for (let i = 0; i < 3; i++) {
        const r = await fetch(`demo/page${i + 1}.png`); if (!r.ok) throw new Error('demo fetch ' + r.status);
        const blob = await r.blob();
        await dbPut('files', { key: id + ':' + i, scoreId: id, idx: i, blob });
        if (i === 0) {
          const bmp = await loadImageBlob(blob); const tw = 320; const th = Math.round(tw * bmp.height / bmp.width);
          const c = document.createElement('canvas'); c.width = tw; c.height = th; c.getContext('2d').drawImage(bmp, 0, 0, tw, th);
          thumb = await makeThumbFromCanvas(c); try { bmp.close(); } catch (e) {}
        }
      }
      const score = {
        id, title: '환희의 송가 (기본 데모)', category: '첼로', kind: 'image', pageCount: 3,
        pageDims: [dims, dims, dims], thumb, bookmarks: [1], createdAt: Date.now(), updatedAt: Date.now(), builtIn: true,
      };
      await dbPut('scores', score);
    }
    await dbPut('meta', { k: 'seeded', v: true });
  } catch (e) { console.warn('seedDemo skipped:', e); }
}

/* ---- setlists ---- */
async function addToSetlistFlow(sc) {
  if (S.setlists.length === 0) {
    const name = prompt('새 세트리스트 이름', '연주 순서 1'); if (!name || !name.trim()) return;
    const sl = { id: uid(), name: name.trim(), items: [sc.id], createdAt: Date.now() }; await dbPut('setlists', sl);
    S.setlists.push(sl); toast(`세트리스트 「${sl.name}」에 추가했어요`); renderLibrary(); return;
  }
  if (S.setlists.length === 1) { await addToSetlist(S.setlists[0], sc.id); return; }
  const list = S.setlists.map((s, i) => `${i + 1}. ${s.name} (${s.items.length})`).join('\n');
  const ans = prompt(`어느 세트리스트에 추가할까요? 번호를 입력하세요.\n${list}\n새로 만들려면 0`, '1');
  if (ans === null) return;
  const n = parseInt(ans, 10);
  if (n === 0) {
    const name = prompt('새 세트리스트 이름', '연주 순서 ' + (S.setlists.length + 1)); if (!name || !name.trim()) return;
    const sl = { id: uid(), name: name.trim(), items: [sc.id], createdAt: Date.now() }; await dbPut('setlists', sl); S.setlists.push(sl);
    toast(`세트리스트 「${sl.name}」에 추가했어요`); renderLibrary(); return;
  }
  const sl = S.setlists[n - 1]; if (!sl) { toast('번호가 맞지 않아요'); return; }
  await addToSetlist(sl, sc.id);
}
async function addToSetlist(sl, scoreId) {
  if (!sl.items.includes(scoreId)) sl.items.push(scoreId);
  await dbPut('setlists', sl); toast(`세트리스트 「${sl.name}」에 추가했어요`); renderLibrary();
}

let currentSetlistId = null;
function openSetlistModal(id) {
  const sl = S.setlists.find((s) => s.id === id); if (!sl) return;
  currentSetlistId = id;
  $id('setlistTitle').textContent = `♪ ${sl.name}`;
  renderSetlistItems();
  openModal('modalSetlist');
}
function renderSetlistItems() {
  const sl = S.setlists.find((s) => s.id === currentSetlistId); const box = $id('setlistItems'); box.innerHTML = '';
  if (!sl) return;
  if (sl.items.length === 0) { box.innerHTML = '<p class="hint">아직 악보가 없습니다. 보관함에서 악보 카드의 「＋ 세트」를 눌러 추가하세요.</p>'; return; }
  sl.items.forEach((sid, i) => {
    const sc = S.scores.find((s) => s.id === sid);
    const row = document.createElement('div'); row.className = 'si';
    row.innerHTML = `<span class="num">${i + 1}</span><span class="nm">${esc(sc ? sc.title : '(삭제된 악보)')}</span>
      <button data-a="up" title="위로">↑</button><button data-a="down" title="아래로">↓</button><button data-a="rm" title="빼기">✕</button>`;
    row.querySelectorAll('button').forEach((b) => b.addEventListener('click', async () => {
      const a = b.dataset.a;
      if (a === 'up' && i > 0) [sl.items[i - 1], sl.items[i]] = [sl.items[i], sl.items[i - 1]];
      if (a === 'down' && i < sl.items.length - 1) [sl.items[i + 1], sl.items[i]] = [sl.items[i], sl.items[i + 1]];
      if (a === 'rm') sl.items.splice(i, 1);
      await dbPut('setlists', sl); renderSetlistItems(); renderSetlistChips(); renderLibrary();
    }));
    box.appendChild(row);
  });
}
async function playSetlist() {
  const sl = S.setlists.find((s) => s.id === currentSetlistId); if (!sl || !sl.items.length) { toast('세트리스트가 비어 있어요'); return; }
  const entries = [];
  for (const sid of sl.items) { const sc = S.scores.find((s) => s.id === sid); if (!sc) continue; for (let p = 0; p < sc.pageCount; p++) entries.push({ score: sc, p }); }
  if (!entries.length) { toast('불러올 악보가 없어요'); return; }
  closeModal(); await openEntries(entries, 0, sl);
}

/* ------------------------------ viewer core ------------------------------ */
let renderSeq = 0;
let pendingRender = null;
function scheduleRender(delay = 80) {
  clearTimeout(pendingRender); pendingRender = setTimeout(() => renderStage(), delay);
}

function currentEntry() { return S.entries[S.idx]; }

async function openScore(score, p = 0) {
  const entries = []; for (let i = 0; i < score.pageCount; i++) entries.push({ score, p: i });
  await openEntries(entries, clamp(p, 0, entries.length - 1), null);
}
async function openEntries(entries, idx, playlist) {
  S.entries = entries; S.idx = idx; S.playlist = playlist; S.screen = 'viewer';
  $id('library').classList.add('hidden'); $id('viewer').classList.remove('hidden');
  $id('viewer').classList.remove('ui-hidden'); S.uiHidden = false;
  S.zoom = 1; $id('zoomSlider').value = 100; $id('zoomLabel').textContent = '100%';
  await renderStage(); requestWake();
}

async function renderStage() {
  const seq = ++renderSeq;
  const stage = $id('stage'); stage.innerHTML = ''; S.layers = [];
  if (!S.entries.length) return;
  if (S.half) await renderHalf(seq); else await renderNormal(seq);
  updateChrome();
}

const TOP_PAD = 64, BOTTOM_PAD = 64;
async function renderNormal(seq) {
  const stage = $id('stage'); const sw = stage.clientWidth, sh = stage.clientHeight;
  const double = S.viewMode === 'double';
  const idxs = double ? [S.idx, S.idx + 1].filter((i) => i < S.entries.length) : [S.idx];
  const wrap = document.createElement('div'); wrap.className = 'pages'; stage.appendChild(wrap);
  const fitH = Math.max(160, sh - TOP_PAD - BOTTOM_PAD - 16);
  for (const i of idxs) {
    const ent = S.entries[i]; if (!ent) continue;
    const dims = getDims(ent.score, ent.p); const aspect = dims.w / dims.h;
    let fitW = double ? Math.min((sw - 24 - 12) / 2, fitH * aspect) : Math.min(sw - 20, fitH * aspect);
    fitW = Math.max(140, fitW);
    const cssW = fitW * S.zoom, cssH = cssW / aspect;
    const layer = makeLayer(ent, i, cssW, cssH);
    wrap.appendChild(layer.holder);
    drawLayer(layer, seq);
  }
}

function makeLayer(ent, entryIdx, cssW, cssH) {
  const holder = document.createElement('div'); holder.className = 'page-holder';
  holder.dataset.entry = String(entryIdx); holder.dataset.page = String(ent.p);
  holder.style.width = cssW + 'px'; holder.style.height = cssH + 'px';
  const pc = document.createElement('canvas'); pc.className = 'pdf-canvas';
  const ic = document.createElement('canvas'); ic.className = 'ink-canvas';
  holder.append(pc, ic);
  const layer = { entryIdx, scoreId: ent.score.id, page: ent.p, holder, pc, ic, cssW, cssH, ready: false };
  S.layers.push(layer);
  return layer;
}

async function drawLayer(layer, seq) {
  const ent = S.entries[layer.entryIdx]; if (!ent) return;
  try {
    const pxW = Math.min(Math.round(layer.cssW * DPR() * 1.35), 2600);
    await renderPageCanvas(ent.score, ent.p, layer.pc, Math.max(200, pxW));
    if (seq !== renderSeq) return;
    const ann = await getAnn(ent.score.id, ent.p);
    if (seq !== renderSeq) return;
    layer.ready = true; redrawInk(layer, ann.items);
  } catch (e) { console.error('page render error', e); toast('페이지를 그리지 못했어요: ' + (e.message || e)); }
  // prefetch next page
  prefetchAround();
}

let prefetching = false;
async function prefetchAround() {
  if (prefetching) return; const i = S.idx + (S.viewMode === 'double' && !S.half ? 2 : 1);
  const ent = S.entries[i]; if (!ent) return;
  prefetching = true;
  try { if (ent.score.kind === 'pdf') await getPdfPage(ent.score, ent.p); else await getImageBitmap(ent.score, ent.p); } catch (e) {}
  prefetching = false;
}

async function renderHalf(seq) {
  const stage = $id('stage'); const sw = stage.clientWidth, sh = stage.clientHeight;
  const wrap = document.createElement('div'); wrap.className = 'half-wrap'; stage.appendChild(wrap);
  const topBox = document.createElement('div'); topBox.className = 'half top'; const botBox = document.createElement('div'); botBox.className = 'half bottom';
  wrap.append(topBox, botBox);
  const entBot = S.entries[S.idx]; const entTop = S.entries[S.idx + 1];
  const dims = getDims(entBot.score, entBot.p); const aspect = dims.w / dims.h;
  const halfH = sh / 2 - 1;
  const scale = Math.min((sw - 10) / dims.w, halfH / (dims.h / 2)) * Math.min(S.zoom, 1.35);
  const pageW = dims.w * scale, pageH = dims.h * scale;

  if (entTop) {
    const layer = makeLayer(entTop, S.idx + 1, pageW, pageH);
    layer.holder.style.position = 'absolute'; layer.holder.style.left = '50%'; layer.holder.style.marginLeft = (-pageW / 2) + 'px'; layer.holder.style.top = '0px';
    layer.holder.style.boxShadow = 'none';
    topBox.appendChild(layer.holder); drawLayer(layer, seq);
  } else { topBox.innerHTML = '<div class="half-hint">마지막 페이지입니다</div>'; }

  const layer2 = makeLayer(entBot, S.idx, pageW, pageH);
  layer2.holder.style.position = 'absolute'; layer2.holder.style.left = '50%'; layer2.holder.style.marginLeft = (-pageW / 2) + 'px'; layer2.holder.style.top = (-pageH / 2) + 'px';
  layer2.holder.style.boxShadow = 'none';
  botBox.appendChild(layer2.holder); drawLayer(layer2, seq);
}

function updateChrome() {
  const ent = currentEntry(); if (!ent) return;
  const total = S.entries.length;
  $id('vTitle').textContent = ent.score.title;
  $id('vMeta').textContent = `${S.idx + 1} / ${total}쪽${S.half ? ' · 하프' : ''}${S.playlist ? ' · ♪ ' + S.playlist.name : ''}`;
  $id('pageSlider').max = String(total); $id('pageSlider').value = String(S.idx + 1);
  $id('pageLabel').textContent = `${S.idx + 1} / ${total}`;
  const starred = (ent.score.bookmarks || []).includes(ent.p);
  $id('btnStar').textContent = starred ? '★' : '☆';
  $id('btnStar').style.color = starred ? '#f59e0b' : '';
  $id('btnLayout').textContent = S.viewMode === 'double' ? '2쪽' : '1쪽';
  $id('btnLayout').classList.toggle('on', S.viewMode === 'double');
  $id('btnHalf').classList.toggle('on', S.half);
  $id('btnPenOnly').classList.toggle('on', S.penOnly);
  $id('btnPenOnly').textContent = S.penOnly ? '🖊 S펜 전용' : '👆 손가락 필기';
  $id('zoomSlider').value = String(Math.round(S.zoom * 100)); $id('zoomLabel').textContent = Math.round(S.zoom * 100) + '%';
}

/* navigation */
function goPrev() {
  if (S.idx <= 0) { toast('첫 페이지입니다', 900); return; }
  S.idx -= 1; renderStage();
}
function goNext() {
  if (S.idx >= S.entries.length - 1) { toast('마지막 페이지입니다', 900); return; }
  S.idx += 1; renderStage();
}
function stepDir(dir) {
  const step = (S.viewMode === 'double' && !S.half) ? 2 : 1;
  if (dir < 0) { if (S.idx <= 0) { toast('첫 페이지입니다', 900); return; } S.idx = Math.max(0, S.idx - step); }
  else { if (S.idx >= S.entries.length - 1) { toast('마지막 페이지입니다', 900); return; } S.idx = Math.min(S.entries.length - 1, S.idx + step); }
  renderStage();
}
function jumpPage(p) { S.idx = clamp(p, 0, S.entries.length - 1); renderStage(); }
function toggleUI() {
  S.uiHidden = !S.uiHidden; $id('viewer').classList.toggle('ui-hidden', S.uiHidden);
}

/* ------------------------------ annotation drawing ------------------------------ */
function drawItem(ctx, it, w, h) {
  if (it.type === 'pen' || it.type === 'hi') drawStroke(ctx, it, w, h);
  else if (it.type === 'stamp') drawStamp(ctx, it, w, h);
  else if (it.type === 'text') drawTextItem(ctx, it, w, h);
}
function drawStroke(ctx, st, w, h) {
  const pts = st.pts; if (!pts || !pts.length) return;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = st.color; ctx.fillStyle = st.color;
  if (st.type === 'hi') ctx.globalAlpha = 0.38;
  if (pts.length === 1) {
    const r = Math.max(0.7, (st.size * w) / 2); ctx.beginPath(); ctx.arc(pts[0][0] * w, pts[0][1] * h, r, 0, Math.PI * 2); ctx.fill(); ctx.restore(); return;
  }
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    ctx.lineWidth = st.type === 'hi' ? Math.max(1, st.size * w) : Math.max(0.6, st.size * w * (0.42 + (b[2] ?? 0.5) * 1.05));
    ctx.beginPath(); ctx.moveTo(a[0] * w, a[1] * h);
    // midpoint smoothing for short segments
    ctx.lineTo(b[0] * w, b[1] * h); ctx.stroke();
  }
  ctx.restore();
}
function drawStamp(ctx, it, w, h) {
  const cx = it.x * w, cy = it.y * h, sp = it.size * w;
  if (it.glyph === '𝄐') {
    ctx.save(); ctx.strokeStyle = it.color; ctx.fillStyle = it.color; ctx.lineWidth = Math.max(1.4, sp * 0.11); ctx.lineCap = 'round';
    const r = sp * 0.52, ac = cy - sp * 0.16;
    ctx.beginPath(); ctx.arc(cx, ac, r, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, ac + r * 0.95, Math.max(1.1, sp * 0.11), 0, Math.PI * 2); ctx.fill();
    ctx.restore(); return;
  }
  ctx.save(); ctx.fillStyle = it.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(sp)}px "Noto Music","Bravura","Noto Sans Symbols 2","Noto Sans Symbols","Segoe UI Symbol","Apple Symbols","DejaVu Sans",sans-serif`;
  ctx.fillText(it.glyph, cx, cy); ctx.restore();
}
function drawTextItem(ctx, it, w, h) {
  const sp = it.size * w; ctx.save();
  ctx.font = `600 ${Math.round(sp)}px "Pretendard","Noto Sans KR",sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const tw = ctx.measureText(it.text).width; const px = it.x * w, py = it.y * h;
  const pad = sp * 0.3; const ww = Math.max(12, it.text.length) * sp * 0.6;
  ctx.fillStyle = 'rgba(255,255,255,.82)'; roundRect(ctx, px - pad, py - sp * 0.72, Math.max(tw, ww) + pad * 2, sp * 1.44, sp * 0.35); ctx.fill();
  ctx.fillStyle = it.color; ctx.fillText(it.text, px, py); ctx.restore();
}
function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
function redrawInk(layer, items) {
  const dpr = DPR(); const c = layer.ic;
  const w = Math.max(1, Math.round(layer.cssW * dpr)), h = Math.max(1, Math.round(layer.cssH * dpr));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const ctx = c.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
  for (const it of items) drawItem(ctx, it, w, h);
}
function layerByEntry(idx) { return S.layers.find((l) => l.entryIdx === idx); }

/* ------------------------------ pointer input ------------------------------ */
const stage = $id('stage');
const ptrs = new Map();
let draw = null, erasing = null, pinch = null, tapInfo = null, pan = null;

function normalizedFromEvent(e, layer) {
  const r = layer.holder.getBoundingClientRect();
  const x = clamp((e.clientX - r.left) / r.width, -0.02, 1.02), y = clamp((e.clientY - r.top) / r.height, -0.02, 1.02);
  const pr = (e.pointerType === 'pen' && e.pressure > 0) ? e.pressure : 0.5;
  return [x, y, pr];
}
function activeLayer() {
  // current bottom page layer (in half mode prefer bottom = current page)
  const cur = layerByEntry(S.idx); if (cur) return cur; return S.layers[0];
}
function strokeWidthNorm() { return S.size / 800; }
function hiWidthNorm() { return (S.size * 4.2) / 800; }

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

stage.addEventListener('pointerdown', (e) => {
  if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
  const holder = e.target.closest('.page-holder');
  const layer = holder ? S.layers.find((l) => l.holder === holder) : null;
  ptrs.set(e.pointerId, { type: e.pointerType, x: e.clientX, y: e.clientY });
  const touchCount = Array.from(ptrs.values()).filter((p) => p.type === 'touch').length;
  if (touchCount === 2) { startPinch(); abortDraw(); return; }
  const isTouch = e.pointerType === 'touch';
  const canDraw = S.tool !== 'none' && layer && (!isTouch || !S.penOnly);
  if (canDraw) {
    e.preventDefault();
    if (S.tool === 'stamp') { placeStamp(layer, e); return; }
    if (S.tool === 'text') { placeText(layer, e); return; }
    if (S.tool === 'eraser') {
      erasing = { layer, pointerId: e.pointerId };
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      eraseAt(layer, e.clientX, e.clientY); return;
    }
    const [x, y, pr] = normalizedFromEvent(e, layer);
    const item = { type: S.tool === 'hi' ? 'hi' : 'pen', color: S.color, size: S.tool === 'hi' ? hiWidthNorm() : strokeWidthNorm(), pts: [[x, y, pr]] };
    draw = { layer, item, pointerId: e.pointerId, lastCount: 1 };
    try { stage.setPointerCapture(e.pointerId); } catch (err) {}
    return;
  }
  tapInfo = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
  pan = { id: e.pointerId, x: e.clientX, y: e.clientY, sl: stage.scrollLeft, st: stage.scrollTop };
});

stage.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId); if (p) { p.x = e.clientX; p.y = e.clientY; }
  if (pinch) { updatePinch(); return; }
  if (draw && e.pointerId === draw.pointerId) {
    e.preventDefault();
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e];
    const layer = draw.layer; const ctx = layer.ic.getContext('2d'); const dpr = DPR(); const w = layer.ic.width, h = layer.ic.height;
    for (const ev of evs) {
      const pt = normalizedFromEvent(ev, layer);
      const prev = draw.item.pts[draw.item.pts.length - 1];
      if (Math.abs(pt[0] - prev[0]) * layer.cssW < 0.6 && Math.abs(pt[1] - prev[1]) * layer.cssH < 0.6) continue;
      draw.item.pts.push(pt);
      // incremental draw of last segment
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = draw.item.color;
      if (draw.item.type === 'hi') { ctx.globalAlpha = 0.38; ctx.lineWidth = Math.max(1, draw.item.size * w); }
      else ctx.lineWidth = Math.max(0.6, draw.item.size * w * (0.42 + pt[2] * 1.05));
      ctx.beginPath(); ctx.moveTo(prev[0] * w, prev[1] * h); ctx.lineTo(pt[0] * w, pt[1] * h); ctx.stroke(); ctx.restore();
    }
    return;
  }
  if (erasing && e.pointerId === erasing.pointerId) { e.preventDefault(); eraseAt(erasing.layer, e.clientX, e.clientY); return; }
  if (pan && e.pointerId === pan.id && tapInfo) {
    const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      tapInfo.moved = true;
      if (stage.scrollWidth > stage.clientWidth || stage.scrollHeight > stage.clientHeight) {
        stage.scrollLeft = pan.sl - dx; stage.scrollTop = pan.st - dy; e.preventDefault();
      }
    }
    return;
  }
  if (tapInfo && tapInfo.id === e.pointerId) {
    if (Math.hypot(e.clientX - tapInfo.x, e.clientY - tapInfo.y) > 12) tapInfo.moved = true;
  }
});

function endPointer(e) {
  ptrs.delete(e.pointerId);
  if (pinch && Array.from(ptrs.values()).filter((p) => p.type === 'touch').length < 2) { pinch = null; scheduleRender(60); }
  if (draw && e.pointerId === draw.pointerId) {
    const d = draw; draw = null;
    if (d.item.pts.length > 1) {
      addHistoryAdd(d.layer, d.item).then(() => redrawInk(d.layer, annCache.get(d.layer.scoreId + ':' + d.layer.page).items));
    } else { redrawInk(d.layer, annCache.get(d.layer.scoreId + ':' + d.layer.page)?.items || []); }
    return;
  }
  if (erasing && e.pointerId === erasing.pointerId) { erasing = null; return; }
  if (pan && e.pointerId === pan.id) pan = null;
  if (tapInfo && tapInfo.id === e.pointerId) {
    const ti = tapInfo; tapInfo = null;
    const dt = performance.now() - ti.t;
    if (!ti.moved && dt < 500) {
      const el = document.elementFromPoint(ti.x, ti.y);
      const holderEl = el && el.closest ? el.closest('.page-holder') : null;
      const r = holderEl ? holderEl.getBoundingClientRect() : stage.getBoundingClientRect();
      const fx = (ti.x - r.left) / r.width;
      if (fx < 0.25) stepDir(-1); else if (fx > 0.75) stepDir(1); else toggleUI();
    }
  }
}
stage.addEventListener('pointerup', endPointer);
stage.addEventListener('pointercancel', endPointer);
function abortDraw() { draw = null; erasing = null; pan = null; }
/* iOS Safari: block system pinch-zoom / double-tap zoom on the score viewer */
document.addEventListener('gesturestart', (e) => { if (S.screen === 'viewer' || !$id('modalBackdrop').classList.contains('hidden')) e.preventDefault(); }, { passive: false });
stage.addEventListener('dblclick', (e) => e.preventDefault());

function startPinch() {
  const ts = Array.from(ptrs.values()).filter((p) => p.type === 'touch'); if (ts.length < 2) return;
  pinch = { d0: Math.max(10, Math.hypot(ts[0].x - ts[1].x, ts[0].y - ts[1].y)), z0: S.zoom };
}
function updatePinch() {
  const ts = Array.from(ptrs.values()).filter((p) => p.type === 'touch'); if (ts.length < 2) return;
  const d = Math.hypot(ts[0].x - ts[1].x, ts[0].y - ts[1].y);
  const z = Math.round(clamp(pinch.z0 * d / pinch.d0, 0.5, 3) * 100) / 100;
  if (Math.abs(z - S.zoom) > 0.03) { S.zoom = z; scheduleRender(120); }
}

async function placeStamp(layer, e) {
  const [x, y] = normalizedFromEvent(e, layer);
  const item = { type: 'stamp', glyph: S.stampGlyph, x, y, size: 0.062, color: S.color };
  await addHistoryAdd(layer, item); redrawInk(layer, (await getAnn(layer.scoreId, layer.page)).items);
}
async function placeText(layer, e) {
  const [x, y] = normalizedFromEvent(e, layer);
  const txt = prompt('메모를 입력하세요'); if (!txt || !txt.trim()) return;
  const item = { type: 'text', text: txt.trim().slice(0, 60), x, y, size: 0.036, color: S.color };
  await addHistoryAdd(layer, item); redrawInk(layer, (await getAnn(layer.scoreId, layer.page)).items);
}
function eraseAt(layer, cx, cy) {
  const ann = annCache.get(layer.scoreId + ':' + layer.page); if (!ann) return;
  const r = layer.holder.getBoundingClientRect(); const px = cx - r.left, py = cy - r.top;
  const th = 14;
  for (let i = ann.items.length - 1; i >= 0; i--) {
    const it = ann.items[i];
    if (hitItem(it, px, py, r.width, r.height, th)) { eraseItemAt(layer, i); return; }
  }
}
function hitItem(it, px, py, w, h, th) {
  if (it.type === 'pen' || it.type === 'hi') {
    const pts = it.pts; const r = Math.max(th, (it.size * w) / 2);
    if (pts.length === 1) return Math.hypot(pts[0][0] * w - px, pts[0][1] * h - py) < r + 2;
    for (let i = 1; i < pts.length; i++) {
      const ax = pts[i - 1][0] * w, ay = pts[i - 1][1] * h, bx = pts[i][0] * w, by = pts[i][1] * h;
      if (distToSeg(px, py, ax, ay, bx, by) < r) return true;
    }
    return false;
  }
  if (it.type === 'stamp') { const s = it.size * w * 0.6; return Math.abs(it.x * w - px) < s && Math.abs(it.y * h - py) < s; }
  if (it.type === 'text') { const s = it.size * w; const tw = it.text.length * s * 0.62; return px > it.x * w - s && px < it.x * w + tw && Math.abs(py - it.y * h) < s * 0.8; }
  return false;
}
function distToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay; const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/* undo / redo */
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
  if (!confirm('이 페이지의 필기·스탬프를 모두 지울까요? (되돌리기 가능)')) return;
  const h = hist(key); h.undo.push({ type: 'clear', items: ann.items.slice() }); h.redo.length = 0;
  ann.items = []; saveAnn(key); const layer = layerByEntry(S.idx); if (layer) redrawInk(layer, []); updateUndoButtons();
}

/* ------------------------------ keyboard & pedal ------------------------------ */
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
    if (S.half && !pedal.halfSync) { stepDir(-1); stepDir(-1); } else stepDir(-1);
  } else {
    if (S.half && !pedal.halfSync) { stepDir(1); stepDir(1); } else stepDir(1);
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
    const code = e.code || e.key;
    if (pedalLearn === 'prev') pedal.customPrev = code; else pedal.customNext = code;
    savePedal(); pedalLearn = null; updatePedalUI();
    logPedal(e, '키 학습 완료', pedalLearn);
    toast(`저장됨: ${code}`); return;
  }
  if (S.screen !== 'viewer') return;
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

/* ------------------------------ practice tools ------------------------------ */
let audioCtx = null;
let audioUnlocked = false;
function ac() {
  if (!audioCtx) { const C = window.AudioContext || window.webkitAudioContext; audioCtx = new C(); }
  if (audioCtx.state !== 'running') { try { audioCtx.resume(); } catch (e) {} }
  return audioCtx;
}
/* iOS Safari: AudioContext must be created/resumed inside a user gesture and unlocked with a silent buffer */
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
  $id('metroToggle').textContent = '■ 정지'; $id('metroToggle').classList.remove('primary');
}
function metroStop() {
  if (!metro.playing) return; metro.playing = false; clearInterval(metro.timer); metro.timer = null;
  $id('metroToggle').textContent = '▶ 시작'; $id('metroToggle').classList.add('primary');
}
function setBpm(v) {
  metro.bpm = clamp(Math.round(v), 30, 220); $id('bpmSlider').value = String(metro.bpm); $id('bpmVal').textContent = String(metro.bpm);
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

/* ------------------------------ wake lock ------------------------------ */
let wakeLock = null;
async function requestWake() {
  if (!S.awake || !('wakeLock' in navigator)) return;
  try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } catch (e) {}
}
function releaseWake() { if (wakeLock) { try { wakeLock.release(); } catch (e) {} wakeLock = null; } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.screen === 'viewer') requestWake(); });

/* ------------------------------ compose & share ------------------------------ */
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
function canvasToBlob(c, type = 'image/png', q) {
  return new Promise((res) => c.toBlob((b) => res(b), type, q));
}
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
  const ent = currentEntry(); const memo = $id('shareMemo').value.trim();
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
async function sharePagePng() {
  const ent = currentEntry(); if (!ent) return;
  setShareStatus('이미지를 만드는 중…');
  const blob = await prepareSharePng();
  const fname = `트리니티스코어_${ent.score.title.replace(/[\\/:*?"<>|]/g, '_')}_p${ent.p + 1}.png`;
  const file = new File([blob], fname, { type: 'image/png' });
  const r = await shareFiles([file], `트리니티스코어 - ${ent.score.title}`, shareText());
  setShareStatus(r === 'shared' ? '공유 시트를 열었어요.' : r === 'cancelled' ? '공유를 취소했어요.' : '공유를 지원하지 않아 이미지 파일로 저장했어요.');
}
async function sharePdf() {
  const ent = currentEntry(); if (!ent) return;
  if (ent.score.kind !== 'pdf') { setShareStatus('이 악보는 이미지 악보예요. 「현재 페이지 이미지」로 보내 주세요.'); return; }
  setShareStatus('PDF를 준비하는 중…');
  const rec = await dbGet('files', ent.score.id + ':0'); if (!rec) { setShareStatus('원본 PDF를 찾지 못했어요.'); return; }
  const fname = ent.score.title.replace(/[\\/:*?"<>|]/g, '_') + '.pdf';
  const file = new File([rec.blob], fname, { type: 'application/pdf' });
  const r = await shareFiles([file], `트리니티스코어 - ${ent.score.title}`, shareText());
  setShareStatus(r === 'shared' ? '공유 시트를 열었어요.' : r === 'cancelled' ? '공유를 취소했어요.' : '공유를 지원하지 않아 PDF 파일로 저장했어요.');
}
function shareEmail() {
  const ent = currentEntry(); if (!ent) return;
  const memo = $id('shareMemo').value.trim();
  const subject = `[트리니티스코어] ${ent.score.title} ${ent.p + 1}쪽`;
  const body = [memo, '', `악보: ${ent.score.title} (${ent.p + 1}쪽)`, `트리니티스코어 앱: ${APP_URL}`, '', '※ 파일 첨부는 앱의 공유 버튼에서 「이메일」을 골라 보내 주세요.'].join('\n');
  const url = 'mailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  window.__lastMailto = url;
  try { const a = document.createElement('a'); a.href = url; a.target = '_self'; document.body.appendChild(a); a.click(); a.remove(); } catch (e) {}
  setShareStatus('이메일 앱의 새 메일 창을 열었어요. (파일 첨부는 「보내기」 버튼으로)');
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
function setShareStatus(msg) { $id('shareStatus').textContent = msg; }
async function exportJsonDownload() {
  const data = await buildBackup(); downloadBlob(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), `trinityscore-backup-${Date.now()}.json`); toast('백업 JSON을 저장했어요');
}
async function restoreBackupFile(file) {
  try {
    const data = JSON.parse(await file.text()); if (!data || data.app !== 'TrinityScore') { toast('트리니티스코어 백업 파일이 아니에요'); return; }
    await loadScores(); const ids = new Set(S.scores.map((s) => s.id)); let restored = 0, skipped = 0;
    for (const a of (data.annotations || [])) {
      const sid = a.key.split(':')[0]; if (!ids.has(sid)) { skipped++; continue; }
      const cur = await getAnn(a.key.split(':')[0], Number(a.key.split(':')[1]));
      const seen = new Set(cur.items.map((i) => JSON.stringify(i)));
      for (const it of a.items) if (!seen.has(JSON.stringify(it))) { cur.items.push(it); restored++; }
      saveAnn(cur.key);
    }
    for (const sl of (data.setlists || [])) if (!S.setlists.find((x) => x.id === sl.id)) { await dbPut('setlists', sl); S.setlists.push(sl); }
    await loadScores(); renderLibrary();
    toast(`백업 복원: 필기 ${restored}개${skipped ? ` · 원본 악보가 없는 ${skipped}쪽은 건너뜀` : ''}`, 4000);
  } catch (e) { toast('백업을 읽지 못했어요: ' + e.message); }
}

/* ------------------------------ IMSLP ------------------------------ */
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
  // 1) MediaWiki API via JSONP (IMSLP does not send Access-Control-Allow-Origin, so plain fetch is blocked by CORS)
  try { const j = await imslpJsonp(base); if (j && j.query) return j.query.search || []; } catch (e) { /* fall through */ }
  // 2) MediaWiki API via fetch with origin=* (works on networks/proxies that add CORS headers)
  try {
    const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 6000);
    const r = await fetch(base + '&origin=*', { signal: ctrl.signal }); clearTimeout(tm);
    if (r.ok) { const j = await r.json(); if (j && j.query) return j.query.search || []; }
  } catch (e) { /* blocked or offline → fallback card */ }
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

/* ------------------------------ thumbnails ------------------------------ */
const thumbCache = new Map();
async function pageThumb(score, p) {
  const k = score.id + ':' + p; if (thumbCache.has(k)) return thumbCache.get(k);
  const c = document.createElement('canvas'); await renderPageCanvas(score, p, c, 220);
  const url = c.toDataURL('image/jpeg', 0.6); thumbCache.set(k, url); return url;
}
async function openThumbs() {
  const ent = currentEntry(); if (!ent) return;
  $id('thumbsTitle').textContent = `쪽 미리보기 — ${ent.score.title}`;
  const bm = ent.score.bookmarks || []; const chips = $id('bookmarkChips');
  chips.innerHTML = bm.length ? '' : '<span class="hint">별표(☆)한 페이지가 없어요.</span>';
  bm.slice().sort((a, b) => a - b).forEach((p) => {
    const b = document.createElement('button'); b.className = 'chip on'; b.textContent = `★ ${p + 1}쪽`;
    b.addEventListener('click', () => { closeModal(); jumpPage(firstEntryOfScore(ent.score.id, p)); }); chips.appendChild(b);
  });
  const grid = $id('thumbsGrid'); grid.innerHTML = '';
  const entries = S.entries;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const d = document.createElement('div'); d.className = 'th' + (i === S.idx ? ' cur' : '');
    d.innerHTML = `<img alt=""><span class="n">${i + 1}</span>${(e.score.bookmarks || []).includes(e.p) ? '<span class="st">★</span>' : ''}`;
    d.addEventListener('click', () => { closeModal(); jumpPage(i); });
    grid.appendChild(d);
    pageThumb(e.score, e.p).then((u) => { d.querySelector('img').src = u; }).catch(() => {});
  }
  openModal('modalThumbs');
}
function firstEntryOfScore(scoreId, p) {
  for (let i = 0; i < S.entries.length; i++) if (S.entries[i].score.id === scoreId && S.entries[i].p === p) return i;
  return 0;
}

/* ------------------------------ modals ------------------------------ */
function openModal(id) {
  $id('modalBackdrop').classList.remove('hidden');
  $$('#modalBackdrop .sheet').forEach((s) => s.classList.toggle('hidden', s.id !== id));
}
function closeModal() {
  $id('modalBackdrop').classList.add('hidden');
  if (pedalLearn) { pedalLearn = null; updatePedalUI(); }
}

/* ------------------------------ UI wiring ------------------------------ */
function buildColors() {
  const box = $id('colorRow'); box.innerHTML = '';
  COLORS.forEach((c) => {
    const b = document.createElement('button'); b.style.background = c; b.dataset.color = c; b.title = c;
    b.addEventListener('click', () => { S.color = c; updateColorActive(); });
    box.appendChild(b);
  });
  updateColorActive();
}
function updateColorActive() { $$('#colorRow button').forEach((b) => b.classList.toggle('on', b.dataset.color === S.color)); }
function buildStamps() {
  const row = $id('stampRow'); row.innerHTML = '';
  STAMPS.forEach(([g, label]) => {
    const b = document.createElement('button'); b.textContent = g; b.title = label; b.dataset.glyph = g;
    b.addEventListener('click', () => {
      S.stampGlyph = g; S.tool = 'stamp'; syncTools();
    });
    row.appendChild(b);
  });
}
function syncTools() {
  $$('#toolDock .tool').forEach((b) => b.classList.toggle('on', b.dataset.tool === S.tool));
  $$('#stampRow button').forEach((b) => b.classList.toggle('on', b.dataset.glyph === S.stampGlyph));
  $id('stampRow').classList.toggle('hidden', S.tool !== 'stamp');
  $id('sizeSlider').value = String(S.size);
  stage.style.cursor = (S.tool === 'none' || (S.penOnly && S.tool !== 'none')) ? 'default' : 'crosshair';
  updateUndoButtons();
}

function wireUI() {
  // library
  $id('btnAddScore').addEventListener('click', () => $id('fileInput').click());
  $id('fileInput').addEventListener('change', async (e) => { const fl = Array.from(e.target.files || []); e.target.value = ''; await importFiles(fl); });
  $id('btnRestoreJson').addEventListener('click', () => $id('jsonInput').click());
  $id('jsonInput').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) await restoreBackupFile(f); });
  $id('btnImslpOpen').addEventListener('click', () => { openModal('modalImslp'); imslpRenderChips(); imslpUpdateLinks(); setTimeout(() => $id('imslpQ').focus(), 80); runImslpSearch(); });
  $id('searchInput').addEventListener('input', (e) => { S.q = e.target.value; renderLibrary(); });
  $$('#catChips .chip').forEach((c) => c.addEventListener('click', () => {
    S.cat = c.dataset.cat; $$('#catChips .chip').forEach((x) => x.classList.toggle('on', x === c)); renderLibrary();
  }));
  $id('btnNewSetlist').addEventListener('click', async () => {
    const name = prompt('새 세트리스트 이름', '연주 순서 ' + (S.setlists.length + 1)); if (!name || !name.trim()) return;
    const sl = { id: uid(), name: name.trim(), items: [], createdAt: Date.now() }; await dbPut('setlists', sl); S.setlists.push(sl); renderLibrary(); openSetlistModal(sl.id);
  });
  $id('btnSetlistPlay').addEventListener('click', playSetlist);
  $id('btnSetlistRename').addEventListener('click', async () => {
    const sl = S.setlists.find((s) => s.id === currentSetlistId); if (!sl) return; const n = prompt('세트리스트 이름', sl.name); if (n && n.trim()) { sl.name = n.trim(); await dbPut('setlists', sl); $id('setlistTitle').textContent = `♪ ${sl.name}`; renderLibrary(); }
  });
  $id('btnSetlistDelete').addEventListener('click', async () => {
    const sl = S.setlists.find((s) => s.id === currentSetlistId); if (!sl) return; if (!confirm(`세트리스트 「${sl.name}」를 삭제할까요? (악보는 그대로 남아요)`)) return;
    await dbDel('setlists', sl.id); S.setlists = S.setlists.filter((s) => s.id !== sl.id); closeModal(); renderLibrary();
  });

  // viewer top
  $id('btnBack').addEventListener('click', async () => { S.screen = 'library'; releaseWake(); flushAllAnn(); $id('viewer').classList.add('hidden'); $id('library').classList.remove('hidden'); await loadScores(); renderLibrary(); });
  $id('btnPenOnly').addEventListener('click', () => { S.penOnly = !S.penOnly; updateChrome(); syncTools(); toast(S.penOnly ? 'S펜 전용: 펜으로만 필기하고 손가락은 페이지 넘김·확대로 동작해요' : '손가락 필기 모드: 손가락으로도 필기합니다 (넘기기는 툴바의 ✋ 넘기기)', 2600); });
  $id('btnLayout').addEventListener('click', () => {
    S.viewMode = S.viewMode === 'double' ? 'single' : 'double'; if (S.viewMode === 'double' && S.half) S.half = false;
    updateChrome(); renderStage();
  });
  $id('btnHalf').addEventListener('click', () => { S.half = !S.half; if (S.half) S.viewMode = 'single'; updateChrome(); renderStage(); toast(S.half ? '하프 페이지: 위쪽에 다음 페이지, 아래쪽에 지금 페이지가 보여요' : '하프 페이지 꺼짐', 2200); });
  $id('btnPedal').addEventListener('click', () => { updatePedalUI(); renderPedalLog(); openModal('modalPedal'); });
  $id('btnPractice').addEventListener('click', () => { const p = $id('practicePanel'); p.classList.toggle('hidden'); if (!p.classList.contains('hidden')) { p.classList.remove('collapsed'); if (!p.dataset.built) { buildToneButtons(); p.dataset.built = '1'; } } });
  $id('btnShareOpen').addEventListener('click', () => { setShareStatus(''); openModal('modalShare'); prepareSharePng().catch(() => {}); });
  $id('btnMore').addEventListener('click', () => {
    const ent = currentEntry();
    $$('#themeRow .chip').forEach((c) => c.classList.toggle('on', c.dataset.theme === S.theme));
    $id('chkAwake').checked = S.awake;
    $id('moreAbout').textContent = `트리니티스코어 (TrinityScore) · ${ent ? ent.score.title : ''} · ${S.entries.length}쪽 · 오프라인 PWA · 악보와 필기는 이 기기의 IndexedDB에만 저장됩니다.`
      + (('wakeLock' in navigator) ? '' : ' · 이 브라우저(iOS Safari)는 화면 꺼짐 방지(Wake Lock)를 지원하지 않아요. iPad 설정 → 디스플레이 및 밝기 → 자동 잠금을 「안 함」으로 두면 연주 중 화면이 꺼지지 않아요.');
    openModal('modalMore');
  });
  $id('uiHandle').addEventListener('click', () => { S.uiHidden = false; $id('viewer').classList.remove('ui-hidden'); });

  // bottom bar
  $id('btnPrev').addEventListener('click', () => stepDir(-1));
  $id('btnNext').addEventListener('click', () => stepDir(1));
  $id('pageSlider').addEventListener('input', (e) => jumpPage(parseInt(e.target.value, 10) - 1));
  $id('btnStar').addEventListener('click', async () => {
    const ent = currentEntry(); if (!ent) return; const sc = ent.score; sc.bookmarks = sc.bookmarks || [];
    const i = sc.bookmarks.indexOf(ent.p); if (i >= 0) sc.bookmarks.splice(i, 1); else sc.bookmarks.push(ent.p);
    await dbPut('scores', sc); updateChrome(); toast(i >= 0 ? '북마크를 해제했어요' : `${ent.p + 1}쪽을 북마크했어요 ★`, 1400);
  });
  const setZoom = (z) => { S.zoom = clamp(Math.round(z * 100) / 100, 0.5, 3); clearTimeout(pendingRender); renderStage(); };
  $id('zoomSlider').addEventListener('input', (e) => { S.zoom = parseInt(e.target.value, 10) / 100; $id('zoomLabel').textContent = Math.round(S.zoom * 100) + '%'; scheduleRender(180); });
  $id('btnZoomOut').addEventListener('click', () => setZoom(S.zoom - 0.15));
  $id('btnZoomIn').addEventListener('click', () => setZoom(S.zoom + 0.15));

  // tools
  $$('#toolDock .tool').forEach((b) => b.addEventListener('click', () => { S.tool = b.dataset.tool; syncTools(); }));
  $id('sizeSlider').addEventListener('input', (e) => { S.size = parseInt(e.target.value, 10); });
  $id('btnUndo').addEventListener('click', undo);
  $id('btnRedo').addEventListener('click', redo);
  $id('btnClearPage').addEventListener('click', clearPage);

  // modal backdrop
  $id('modalBackdrop').addEventListener('click', (e) => { if (e.target === $id('modalBackdrop')) closeModal(); });
  $$('[data-close]').forEach((b) => b.addEventListener('click', closeModal));

  // pedal controls
  $id('btnLearnPrev').addEventListener('click', () => { pedalLearn = 'prev'; updatePedalUI(); });
  $id('btnLearnNext').addEventListener('click', () => { pedalLearn = 'next'; updatePedalUI(); });
  $id('btnPedalReset').addEventListener('click', () => { pedal = Object.assign({}, PEDAL_DEFAULT, { debounce: pedal.debounce }); savePedal(); updatePedalUI(); toast('기본 키 매핑으로 되돌렸어요'); });
  $id('pedalDebounce').addEventListener('input', (e) => { pedal.debounce = parseInt(e.target.value, 10); savePedal(); $id('pedalDebounceVal').textContent = pedal.debounce + 'ms'; });
  $id('pedalHalfSync').addEventListener('change', (e) => { pedal.halfSync = e.target.checked; savePedal(); });
  $id('testPrevBtn').addEventListener('click', () => { if (S.screen === 'viewer') pedalTrigger('prev', null, true); else logPedal(null, '◀ 이전 테스트', 'prev'); });
  $id('testNextBtn').addEventListener('click', () => { if (S.screen === 'viewer') pedalTrigger('next', null, true); else logPedal(null, '다음 테스트 ▶', 'next'); });
  $id('testClearBtn').addEventListener('click', () => { pedalLog = []; renderPedalLog(); $id('pedalLast').textContent = '아직 신호 없음'; $id('pedalLast').classList.remove('hit'); });
  $id('btnBle').addEventListener('click', bleSearch);

  // share
  $id('btnSharePagePng').addEventListener('click', sharePagePng);
  $id('btnSharePdf').addEventListener('click', sharePdf);
  $id('btnShareEmail').addEventListener('click', shareEmail);
  $id('btnShareJson').addEventListener('click', shareBackup);

  // imslp
  $id('imslpQ').addEventListener('input', () => { imslpUpdateLinks(); clearTimeout(imslpTimer); imslpTimer = setTimeout(() => runImslpSearch(), 650); });
  $id('imslpQ').addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(imslpTimer); runImslpSearch(); } });
  $id('imslpInst').addEventListener('change', () => { imslpRenderChips(); imslpUpdateLinks(); runImslpSearch(); });
  $id('btnImslpGo').addEventListener('click', () => { clearTimeout(imslpTimer); runImslpSearch(); });
  $id('btnImslpAdd').addEventListener('click', () => { closeModal(); $id('fileInput').click(); });

  // more
  $$('#themeRow .chip').forEach((c) => c.addEventListener('click', () => { S.theme = c.dataset.theme; localStorage.setItem('ts_theme', S.theme); applyTheme(); $$('#themeRow .chip').forEach((x) => x.classList.toggle('on', x === c)); }));
  $id('chkAwake').addEventListener('change', (e) => { S.awake = e.target.checked; localStorage.setItem('ts_awake', S.awake ? '1' : '0'); if (S.awake) requestWake(); else releaseWake(); });
  $id('btnThumbs').addEventListener('click', () => { closeModal(); openThumbs(); });
  $id('btnReload').addEventListener('click', () => location.reload());
  $id('btnExportPng').addEventListener('click', async () => {
    const ent = currentEntry(); if (!ent) return; toast('이미지 만드는 중…');
    const c = await composePageCanvas(ent, 1600); const blob = await canvasToBlob(c, 'image/png');
    downloadBlob(blob, `트리니티스코어_${ent.score.title.replace(/[\\/:*?"<>|]/g, '_')}_p${ent.p + 1}.png`); toast('PNG로 저장했어요');
  });
  $id('btnExportJson').addEventListener('click', exportJsonDownload);

  // practice
  $id('btnPracticeClose').addEventListener('click', () => $id('practicePanel').classList.add('hidden'));
  $id('practiceHead').addEventListener('click', (e) => { if (e.target.id !== 'btnPracticeClose') $id('practicePanel').classList.toggle('collapsed'); });
  $id('metroToggle').addEventListener('click', () => metro.playing ? metroStop() : metroStart());
  $id('bpmSlider').addEventListener('input', (e) => setBpm(parseInt(e.target.value, 10)));
  $id('bpmMinus').addEventListener('click', () => setBpm(metro.bpm - 5));
  $id('bpmPlus').addEventListener('click', () => setBpm(metro.bpm + 5));
  $id('bpmTap').addEventListener('click', () => {
    const now = performance.now(); metro.taps = metro.taps.filter((t) => now - t < 3000); metro.taps.push(now);
    if (metro.taps.length >= 2) { const gaps = []; for (let i = 1; i < metro.taps.length; i++) gaps.push(metro.taps[i] - metro.taps[i - 1]);
      const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length; setBpm(60000 / avg); }
  });
  $id('beatSel').addEventListener('change', (e) => { metro.beats = parseInt(e.target.value, 10); });
  $id('metroVol').addEventListener('input', (e) => { metro.vol = parseInt(e.target.value, 10) / 100; });
  $id('tunerBase').addEventListener('change', (e) => { const n = tune.name; tune.base = parseInt(e.target.value, 10); const prev = TUNE_NOTES.find((x) => x.name === n); stopTone(); buildToneButtons(); if (prev) toggleTone(prev); });
  $id('toneVol').addEventListener('input', (e) => { tune.vol = parseInt(e.target.value, 10) / 100; if (tune.gain && audioCtx) tune.gain.gain.setTargetAtTime(Math.max(0.0001, tune.vol * 0.6), audioCtx.currentTime, 0.05); });
  $id('timerToggle').addEventListener('click', timerToggle);
  $id('timerReset').addEventListener('click', timerReset);

  // resize / orientation
  let rz = null; const onRz = () => { clearTimeout(rz); rz = setTimeout(() => { if (S.screen === 'viewer') renderStage(); }, 150); };
  window.addEventListener('resize', onRz); window.addEventListener('orientationchange', () => setTimeout(onRz, 250));
  if (window.ResizeObserver) new ResizeObserver(onRz).observe(stage);
}
function flushAllAnn() {
  for (const key of annCache.keys()) { const ann = annCache.get(key); clearTimeout(saveTimers.get(key)); dbPut('annotations', { key, items: ann.items }).catch(() => {}); }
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

/* ------------------------------ init ------------------------------ */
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
  buildColors(); buildStamps(); syncTools(); updatePedalUI(); renderPedalLog();
  wireUI();
  renderLibrary();
  updateChrome.call(null);
  registerSW();
}
init().catch((e) => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;left:8px;bottom:8px;background:#fee;color:#900;padding:8px;border-radius:8px;z-index:999">초기화 오류: ${esc(e.message || e)}</div>`); });
