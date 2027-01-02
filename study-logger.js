/* ============================================================
   슈퍼보카 학습 로그 (study-logger.js)  v1.2 · 2027-01-02
   ------------------------------------------------------------
   · 기기별 익명 ID(sv_uid)와 캐릭터 이름, 한국시간 날짜와 함께
     - 학습 화면(단어·회화·상황회화·시험·문법·리딩·복습·종합점검)에
       머물며 실제로 활동한 소요시간(초)
     - 공부한 단어·표현/문제 수, 틀린 횟수와 틀린 항목·유형
     을 모아 한 세션 기록으로 전송한다.
   · v1.2 추가: 하루 한 키(sv_day_YYYY-MM-DD)에 화면별·유형별(발음·조립·퀴즈·
     문법·리딩·상황회화·복습·종합점검) 시간(초)·시도·정답을 합친 로컬 요약을
     남긴다(최근 60일). 관리자 '학생별 수업 현황'이 usage-stats.js 를 통해 서버로 올린다.
   · 전송 시점: ① 세트·레슨 완료 ② 학습 화면에서 나갈 때
     ③ pagehide / visibilitychange(hidden) 일 때 (sendBeacon 우선, keepalive fetch)
   · 받는 곳: Google 계정 저장용량이 가득 차(15GB 중 사진 14.86GB) Google Form을
     만들 수 없어, 로그인·가입이 필요 없는 무료 텍스트 저장소(textdb.online)에
     쓴다.  기기(uid)별·날짜별 문서 한 개에 JSONL 로 한 줄씩 덧붙이고,
     문서 주소를 알 수 있게 svl-roster-7q2k 에 uid·이름을 적어 둔다.
     * textdb.online: key 6~60자(0-9a-zA-Z-_), 값 200,000자까지,
       30일 동안 읽거나 쓰지 않은 값은 자동 정리 → 매일 수집기가 읽으면 유지됨.
     * 전송 실패 대비: 보낼 기록을 localStorage outbox(sv_outbox)에 남겨 두고
       다음 화면 열림·전송 때 같은 rid 로 다시 보낸다(중복은 rid 로 걸러냄).
     * 나중에 Google Form 을 만들 수 있게 되면 CONFIG.mode='form' 과
       formUrl/formEntries 만 채우면 된다.
   · 피클 미니앱처럼 바깥 네트워크가 막힌 곳에서는 조용히 실패하고,
     앱 동작에는 어떤 경우에도 영향을 주지 않는다.
   ============================================================ */
(function () {
  'use strict';
  if (window.StudyLogger) return;

  /* ---------- 설정 ---------- */
  var CONFIG = {
    mode: 'textdb',                                     /* 'textdb' | 'form' */
    textdbBase: 'https://textdb.online',
    rosterKey: 'svl-roster-7q2k',                       /* uid 목록(이름) */
    docPrefix: 'svl-u-',                                /* uid·날짜별 문서 key = docPrefix + uid + '-' + YYYYMMDD */
    formUrl: '',
    formEntries: {}
  };
  var MAX_BYTES = 12000;     /* 한 레코드(payload_json 포함) 최대 크기 */
  var IDLE_MS = 60000;       /* 60초 이상 입력이 없으면 유휴로 보고 시간 누적 중지 */
  var MIN_SEC = 5;           /* 시도도 없고 5초 미만이면 버린다 */
  var UID_KEY = 'sv_uid';
  var OUTBOX_KEY = 'sv_outbox';

  var STUDY_VIEWS = { words: 1, conv: 1, scene: 1, test: 1, grammar: 1, reading: 1, review: 1, checkpoint: 1 };

  /* 실패 유형: 종류 코드 → [큰 분류, 세부 이름] */
  var KIND = {
    pron_word:    ['발음', '단어 읽기'],
    pron_sent:    ['발음', '예문 읽기'],
    pron_phrase:  ['발음', '표현 읽기'],
    asm_word:     ['조립', '단어 조립'],
    asm_sent:     ['조립', '문장 조립'],
    asm_phrase:   ['조립', '표현 조립'],
    quiz_meaning: ['퀴즈', '뜻 고르기'],
    quiz_blank:   ['퀴즈', '빈칸 채우기'],
    quiz_spell:   ['퀴즈', '스펠링 쓰기'],
    grammar:      ['문법', '문법 문제'],
    reading_topic:['리딩', '주제 찾기'],
    reading_title:['리딩', '제목 찾기'],
    reading_false:['리딩', '내용 불일치'],
    reading_next: ['리딩', '이어질 문장'],
    scene:        ['상황회화', '상황회화'],
    review:       ['복습', '필수 복습'],
    checkpoint:   ['종합점검', '종합 점검']
  };

  /* ---------- 도우미 ---------- */
  function kstDate(t) { var d = new Date((t || Date.now()) + 9 * 3600000); return d.toISOString().slice(0, 10); }
  function kstHms(t) { var d = new Date((t || Date.now()) + 9 * 3600000); return d.toISOString().slice(11, 19); }
  function ymd(d) { return String(d || '').replace(/-/g, ''); }
  function trimStr(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function jsonBytes(s) {
    try { return new TextEncoder().encode(s).length; } catch (e) { return unescape(encodeURIComponent(s)).length; }
  }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }

  /* ---------- 기기 익명 ID (최초 1회 생성, 영구 보관) ---------- */
  var uid = (function () {
    var v = lsGet(UID_KEY);
    if (v && /^u_[a-z0-9]{6,20}$/.test(v)) return v;
    var cs = 'abcdefghijklmnopqrstuvwxyz0123456789', s = '';
    for (var i = 0; i < 10; i++) s += cs.charAt(Math.floor(Math.random() * cs.length));
    v = 'u_' + s;
    lsSet(UID_KEY, v);
    return v;
  })();

  /* 앱의 charName() 과 같은 규칙: 비어 있거나 기본 이름이면 성별 기본 이름 */
  var DEFAULT_NAMES = ['루나', '토니', '사라', '모세'];
  function studentName() {
    var n = (lsGet('sb2_sb_name') || '').trim();
    if (n && DEFAULT_NAMES.indexOf(n) < 0) return n;
    return lsGet('sb2_sb_gender') === 'girl' ? '사라' : '모세';
  }

  /* ---------- 세션 상태 ---------- */
  var curView = '';
  var curTrack = '';
  var cur = null;            /* 현재 보내지 않은 조각(chunk) */
  var lastSentSig = '';
  var lastInputAt = Date.now();
  var lastTick = Date.now();
  var sendLog = [];          /* 최근 전송 기록(진단용) */

  function newChunk(view, track) {
    return {
      view: view, track: track, start: Date.now(), dur: 0,
      attempts: 0, correct: 0, wrongTotal: 0,
      items: {}, wrongs: {}, weak: {}, cats: {}
    };
  }

  function trackOf(view, ctx) {
    ctx = ctx || {};
    var lv = ctx.level || lsGet('sb2_app_level') || 'm1';
    var cv = ctx.convLv || lsGet('sb2_conv_lv') || 'a1';
    if (view === 'words') return 'word:' + lv;
    if (view === 'conv') return 'conv:' + cv;
    if (view === 'scene') return 'scene:' + (ctx.sceneId || '');
    if (view === 'test') return 'test:' + lv;
    if (view === 'grammar') return 'grammar:' + lv;
    if (view === 'reading') return 'reading:' + lv;
    if (view === 'review') return 'review';
    if (view === 'checkpoint') return 'checkpoint';
    return view || '';
  }

  /* ---------- 시간 누적 ---------- */
  function isVisible() { try { return document.visibilityState !== 'hidden'; } catch (e) { return true; } }
  function tick() {
    try {
      var now = Date.now();
      var dt = (now - lastTick) / 1000;
      lastTick = now;
      if (!cur || !STUDY_VIEWS[cur.view]) return;
      if (!isVisible()) return;
      if (now - lastInputAt > IDLE_MS) return;       /* 60초 넘게 입력 없으면 유휴 */
      if (dt > 0 && dt <= 5) cur.dur += dt;
      else if (dt > 5) cur.dur += 1;                 /* 잠자기·탭 전환 등 긴 간격은 1초만 */
    } catch (e) {}
  }
  function onInput() { lastInputAt = Date.now(); }

  var tickTimer = null;
  function startTimer() {
    if (tickTimer) return;
    lastTick = Date.now();
    try { tickTimer = setInterval(tick, 1000); } catch (e) {}
  }
  function bindEvents() {
    try {
      var evs = ['pointerdown', 'mousedown', 'touchstart', 'keydown', 'input', 'change', 'wheel', 'scroll'];
      for (var i = 0; i < evs.length; i++) {
        document.addEventListener(evs[i], onInput, { capture: true, passive: true });
      }
      window.addEventListener('scroll', onInput, { passive: true });
      document.addEventListener('visibilitychange', function () {
        try {
          if (document.visibilityState === 'hidden') { flush('hidden'); }
          else { lastTick = Date.now(); lastInputAt = Date.now(); }
        } catch (e) {}
      });
      window.addEventListener('pagehide', function () { try { flush('pagehide'); } catch (e) {} });
      window.addEventListener('pageshow', function () { lastTick = Date.now(); });
    } catch (e) {}
  }

  /* ---------- 기록 ---------- */
  function record(kind, ok, item) {
    try {
      if (!cur) return;
      var K = KIND[kind] || [String(kind || '기타'), String(kind || '기타')];
      var id = item && item.id != null ? String(item.id) : (item && item.w != null ? String(item.w) : '');
      if (!id) return;
      var w = (item && (item.w || item.word || item.phrase)) ? String(item.w || item.word || item.phrase) : id;
      var rec = cur.items[id];
      if (!rec) rec = cur.items[id] = { w: w, n: 0, ok: 0, bad: 0 };
      if (!rec.w && w) rec.w = w;
      rec.n++;
      cur.attempts++;
      var cat = K[0];
      if (!cur.cats) cur.cats = {};
      var cs = cur.cats[cat] || (cur.cats[cat] = { att: 0, corr: 0 });
      cs.att++;
      if (ok) { rec.ok++; cur.correct++; cs.corr++; }
      else {
        rec.bad++;
        cur.wrongTotal++;
        var wr = cur.wrongs[id];
        if (!wr) wr = cur.wrongs[id] = { id: id, w: w, n: 0, kinds: {} };
        wr.n++;
        var det = K[0] + ':' + K[1];
        wr.kinds[det] = (wr.kinds[det] || 0) + 1;
        cur.weak[K[0]] = (cur.weak[K[0]] || 0) + 1;
      }
      lastInputAt = Date.now();
    } catch (e) {}
  }

  /* '외웠어요/익혔어요' 로 완료된 항목 (시도 기록이 없어도 공부한 항목으로 남긴다) */
  function mastered(id, word) {
    try {
      if (!cur || !id) return;
      id = String(id);
      if (!cur.items[id]) cur.items[id] = { w: String(word || id), n: 0, ok: 0, bad: 0, done: 1 };
      else cur.items[id].done = 1;
      lastInputAt = Date.now();
    } catch (e) {}
  }

  /* ---------- 기록 만들기 ---------- */
  function rand3() { return Math.floor(Math.random() * 1679616).toString(36); }
  function newRid() { return String(Date.now().toString(36)) + '-' + rand3(); }

  function buildRecord(ch) {
    var ids = Object.keys(ch.items);
    var studied = [];
    for (var i = 0; i < ids.length && i < 50; i++) studied.push(trimStr(ch.items[ids[i]].w, 40));
    var wids = Object.keys(ch.wrongs);
    wids.sort(function (a, b) { return ch.wrongs[b].n - ch.wrongs[a].n; });
    var wrong = [];
    for (var j = 0; j < wids.length && j < 25; j++) {
      var wr = ch.wrongs[wids[j]];
      var ks = Object.keys(wr.kinds).map(function (k) { return k + '×' + wr.kinds[k]; });
      wrong.push({ id: trimStr(wr.id, 24), w: trimStr(wr.w, 40), n: wr.n, kinds: ks });
    }
    var payload = {
      v: 1,
      t0: kstHms(ch.start), t1: kstHms(Date.now()),
      attempts: ch.attempts, correct: ch.correct,
      studied: studied,
      studied_more: Math.max(0, ids.length - studied.length),
      wrong: wrong,
      wrong_more: Math.max(0, wids.length - wrong.length),
      weak: ch.weak,
      cats: ch.cats || {}
    };
    var rec = {
      rid: newRid(),
      uid: uid,
      name: studentName(),
      date: kstDate(),
      track: ch.track,
      duration_sec: Math.round(ch.dur),
      studied_count: ids.length,
      wrong_count: ch.wrongTotal,
      payload_json: JSON.stringify(payload)
    };
    while (jsonBytes(JSON.stringify(rec)) > MAX_BYTES && (payload.studied.length > 5 || payload.wrong.length > 3)) {
      if (payload.studied.length > 5) payload.studied = payload.studied.slice(0, Math.max(5, Math.floor(payload.studied.length / 2)));
      if (payload.wrong.length > 3) payload.wrong = payload.wrong.slice(0, Math.max(3, Math.floor(payload.wrong.length / 2)));
      payload.studied_more = Math.max(0, ids.length - payload.studied.length);
      payload.wrong_more = Math.max(0, wids.length - payload.wrong.length);
      rec.payload_json = JSON.stringify(payload);
    }
    return rec;
  }

  function signature(ch, rec) {
    return [ch.start, rec.track, rec.date, rec.duration_sec, rec.studied_count, rec.wrong_count, rec.payload_json].join('|');
  }

  /* ---------- 날짜별 학습 요약(로컬) ----------
     관리자 '학생별 수업 현황'에 올릴 요약. 하루 한 키(sv_day_YYYY-MM-DD)에
     시간(초)·시도·정답을 화면별·유형별로 합쳐 둔다. 최근 60일만 남긴다. */
  function viewOfTrack(track) {
    var t = String(track || '');
    if (t.indexOf('word:') === 0) return 'words';
    if (t.indexOf('conv:') === 0) return 'conv';
    if (t.indexOf('scene:') === 0) return 'scene';
    if (t.indexOf('test:') === 0) return 'test';
    if (t.indexOf('grammar:') === 0) return 'grammar';
    if (t.indexOf('reading:') === 0) return 'reading';
    if (t === 'review') return 'review';
    if (t === 'checkpoint') return 'checkpoint';
    return '';
  }
  function svDayKey(date) { return 'sv_day_' + date; }
  function addDaySummary(ch, rec) {
    try {
      var date = (rec && rec.date) || kstDate();
      var k = svDayKey(date);
      var s = null;
      try { s = JSON.parse(lsGet(k) || 'null'); } catch (e) {}
      if (!s || typeof s !== 'object') s = { v: 1, sec: 0, att: 0, corr: 0, sessions: 0, views: {}, cats: {}, weak: {} };
      s.sec = Math.round((+s.sec || 0) + (+rec.duration_sec || 0));
      s.att = (+s.att || 0) + (+ch.attempts || 0);
      s.corr = (+s.corr || 0) + (+ch.correct || 0);
      s.sessions = (+s.sessions || 0) + 1;
      var view = viewOfTrack(rec.track);
      if (view && (ch.dur >= 1 || ch.attempts > 0)) {
        var v = s.views[view];
        if (!v) v = s.views[view] = { sec: 0, att: 0, corr: 0 };
        v.sec = Math.round((+v.sec || 0) + (+rec.duration_sec || 0));
        v.att = (+v.att || 0) + (+ch.attempts || 0);
        v.corr = (+v.corr || 0) + (+ch.correct || 0);
      }
      var cats = ch.cats || {};
      Object.keys(cats).forEach(function (c) {
        var a = s.cats[c];
        if (!a) a = s.cats[c] = { att: 0, corr: 0 };
        a.att = (+a.att || 0) + (+cats[c].att || 0);
        a.corr = (+a.corr || 0) + (+cats[c].corr || 0);
      });
      var weak = ch.weak || {};
      Object.keys(weak).forEach(function (c) { s.weak[c] = (+s.weak[c] || 0) + (+weak[c] || 0); });
      lsSet(k, JSON.stringify(s));
      pruneDaySummaries();
    } catch (e) {}
  }
  function pruneDaySummaries() {
    try {
      var keys = [], pre = 'sv_day_';
      for (var i = 0; i < window.localStorage.length; i++) {
        var k = window.localStorage.key(i) || '';
        if (k.indexOf(pre) === 0 && /^\d{4}-\d{2}-\d{2}$/.test(k.slice(pre.length))) keys.push(k);
      }
      if (keys.length <= 60) return;
      keys.sort();
      for (var j = 0; j < keys.length - 60; j++) { try { window.localStorage.removeItem(keys[j]); } catch (e) {} }
    } catch (e) {}
  }
  function summary() {
    var out = {};
    try {
      var pre = 'sv_day_';
      for (var i = 0; i < window.localStorage.length; i++) {
        var k = window.localStorage.key(i) || '';
        if (k.indexOf(pre) !== 0) continue;
        var d = k.slice(pre.length);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
        try { var o = JSON.parse(lsGet(k) || 'null'); if (o && typeof o === 'object') out[d] = o; } catch (e) {}
      }
    } catch (e) {}
    return out;
  }

  /* ---------- 보내기 (textdb.online) ---------- */
  function docKeyFor(date) { return CONFIG.docPrefix + uid + '-' + ymd(date); }
  function docCacheKey(date) { return 'sv_doc_' + date; }

  function readOutbox() {
    try { var a = JSON.parse(lsGet(OUTBOX_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function writeOutbox(a) { try { lsSet(OUTBOX_KEY, JSON.stringify(a.slice(-60))); } catch (e) {} }
  function outboxPush(rec) {
    var a = readOutbox();
    a.push(rec);
    writeOutbox(a);
  }
  function outboxRemove(rid) {
    var a = readOutbox(), out = [];
    for (var i = 0; i < a.length; i++) if (a[i].rid !== rid) out.push(a[i]);
    writeOutbox(out);
  }

  /* 페이지가 닫히는 순간에도 나가도록: 마지막으로 받아 둔 문서 내용(캐시) 뒤에 한 줄을 붙여 sendBeacon */
  function tryBeacon(rec) {
    try {
      if (!navigator.sendBeacon) return false;
      var cached = lsGet(docCacheKey(rec.date));
      if (cached == null) return false;              /* 아직 문서를 받아 본 적 없으면 drain 이 처리 */
      if (cached.indexOf('"' + rec.rid + '"') >= 0 || cached.indexOf(rec.rid) >= 0) return true;
      var base = cached.replace(/\n+$/, '');
      var newText = (base ? base + '\n' : '') + JSON.stringify(rec);
      var params = new URLSearchParams();
      params.append('key', docKeyFor(rec.date));
      params.append('value', newText);
      var ok = navigator.sendBeacon(CONFIG.textdbBase + '/update', params);
      if (ok) lsSet(docCacheKey(rec.date), newText);
      return !!ok;
    } catch (e) { return false; }
  }

  function logSend(rec, ok, note) {
    if (sendLog.length < 30) sendLog.push({ at: kstHms(Date.now()), track: rec.track, dur: rec.duration_sec, studied: rec.studied_count, wrong: rec.wrong_count, ok: !!ok, note: note || '' });
  }

  var draining = false;
  function drain() {
    if (draining) return;
    if (CONFIG.mode !== 'textdb') return;
    draining = true;
    (function step() {
      try {
        var ob = readOutbox();
        if (!ob.length) { draining = false; return; }
        var rec = ob[0];
        var date = rec.date || kstDate();
        var dkey = docKeyFor(date);
        fetch(CONFIG.textdbBase + '/' + encodeURIComponent(dkey), { cache: 'no-store', credentials: 'omit' })
          .then(function (r) { if (!r.ok) throw new Error('get ' + r.status); return r.text(); })
          .then(function (text) {
            text = String(text || '');
            if (text.indexOf(rec.rid) >= 0) {       /* 이미 들어가 있음(비콘·이전 시도) */
              lsSet(docCacheKey(date), text);
              return { ok: true, note: 'already' };
            }
            var base = text.replace(/\n+$/, '');
            var newText = (base ? base + '\n' : '') + JSON.stringify(rec);
            var params = new URLSearchParams();
            params.append('key', dkey);
            params.append('value', newText);
            return fetch(CONFIG.textdbBase + '/update', { method: 'POST', body: params, keepalive: true, credentials: 'omit' })
              .then(function (r2) {
                return r2.json().catch(function () { return null; }).then(function (j) {
                  if (r2.ok && j && j.status === 1) { lsSet(docCacheKey(date), newText); return { ok: true, note: 'post' }; }
                  return { ok: false, note: 'status' };
                });
              });
          })
          .then(function (res) {
            if (res && res.ok) {
              outboxRemove(rec.rid);
              logSend(rec, true, res.note);
              step();
            } else {
              logSend(rec, false, res && res.note);
              draining = false;
            }
          })
          .catch(function () { draining = false; });
      } catch (e) { draining = false; }
    })();
  }

  /* uid 목록(roster): uid → 이름. 읽고 내 것을 넣고, 다시 읽어 확인(덮어쓰기 경합 대비) */
  var rosterBusy = false, rosterTries = 0, lastRosterAt = 0;
  function touchRoster(force) {
    if (CONFIG.mode !== 'textdb') return;
    if (rosterBusy) return;
    if (!force && Date.now() - lastRosterAt < 60000) return;
    rosterBusy = true; lastRosterAt = Date.now();
    var url = CONFIG.textdbBase + '/' + encodeURIComponent(CONFIG.rosterKey);
    function parse(t) { try { var o = JSON.parse(t || '{}'); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; } }
    fetch(url, { cache: 'no-store', credentials: 'omit' })
      .then(function (r) { return r.text(); })
      .then(function (t) {
        var ro = parse(t);
        ro[uid] = { n: studentName(), d: kstDate() };
        var params = new URLSearchParams();
        params.append('key', CONFIG.rosterKey);
        params.append('value', JSON.stringify(ro));
        return fetch(CONFIG.textdbBase + '/update', { method: 'POST', body: params, credentials: 'omit' })
          .then(function (r2) { return r2.json().catch(function () { return null; }); })
          .then(function (j) {
            if (!(j && j.status === 1)) throw new Error('roster post');
            return fetch(url, { cache: 'no-store', credentials: 'omit' }).then(function (r3) { return r3.text(); });
          })
          .then(function (t2) {
            var ro2 = parse(t2);
            if (!ro2[uid] && rosterTries < 3) { rosterTries++; setTimeout(function () { rosterBusy = false; touchRoster(true); }, 500 + Math.floor(Math.random() * 900)); return; }
            rosterTries = 0; rosterBusy = false;
          });
      })
      .catch(function () { rosterBusy = false; });
  }

  /* Google Form 모드(나중에 용량이 비면 쓸 수 있게 남겨 둔 길) */
  function toFormBody(rec) {
    var p = new URLSearchParams();
    var E = CONFIG.formEntries || {};
    ['uid', 'name', 'date', 'track', 'duration_sec', 'studied_count', 'wrong_count', 'payload_json'].forEach(function (k) {
      if (E[k]) p.append(E[k], String(rec[k] == null ? '' : rec[k]));
    });
    return p;
  }
  function sendForm(rec) {
    try {
      var body = toFormBody(rec);
      if (navigator.sendBeacon) { if (navigator.sendBeacon(CONFIG.formUrl, body)) return true; }
      fetch(CONFIG.formUrl, { method: 'POST', mode: 'no-cors', keepalive: true, body: body }).catch(function () {});
      return true;
    } catch (e) { return false; }
  }

  /* 지금까지 쌓인 것을 보낸다. 보낼 새 내용이 없으면 아무 것도 보내지 않는다. */
  function flush(reason) {
    try {
      if (!cur) return false;
      var ch = cur;
      var hasWork = (ch.attempts > 0 || ch.dur >= MIN_SEC);
      if (!hasWork) return false;
      var rec = buildRecord(ch);
      var sig = signature(ch, rec);
      if (sig === lastSentSig) return false;
      lastSentSig = sig;
      addDaySummary(ch, rec);
      var ok = false;
      if (CONFIG.mode === 'form' && CONFIG.formUrl) ok = sendForm(rec);
      else {
        outboxPush(rec);
        var unload = (reason === 'hidden' || reason === 'pagehide');
        if (unload) ok = tryBeacon(rec);
        drain();
        if (!unload) ok = true;
        logSend(rec, ok, unload ? 'beacon' : 'queued');
      }
      /* 보낸 조각은 비우고, 같은 화면에 남아 있으면 새 조각으로 이어서 센다 */
      cur = newChunk(ch.view, ch.track);
      cur.start = Date.now();
      lastTick = Date.now();
      lastInputAt = Date.now();
      return ok;
    } catch (e) { return false; }
  }

  /* ---------- 화면 전환 ---------- */
  function setView(view, ctx) {
    try {
      view = view || '';
      if (view === curView && cur !== null) return;
      if (cur && (cur.attempts > 0 || cur.dur >= MIN_SEC)) flush('leave');
      curView = view;
      if (STUDY_VIEWS[view]) {
        curTrack = trackOf(view, ctx);
        cur = newChunk(view, curTrack);
        lastInputAt = Date.now();
        lastTick = Date.now();
      } else {
        cur = null;
        curTrack = '';
      }
    } catch (e) {}
  }

  /* ---------- 공개 API ---------- */
  window.StudyLogger = {
    config: CONFIG,
    setView: setView,
    record: record,
    mastered: mastered,
    flush: flush,
    uid: uid,
    drain: drain,
    touchRoster: touchRoster,
    outbox: function () { return readOutbox(); },
    summary: summary,
    /* 진단용 */
    status: function () {
      return {
        uid: uid, view: curView, track: curTrack,
        dur: cur ? Math.round(cur.dur) : 0,
        attempts: cur ? cur.attempts : 0,
        studied: cur ? Object.keys(cur.items).length : 0,
        wrong: cur ? cur.wrongTotal : 0,
        outbox: readOutbox().length,
        sends: sendLog.slice()
      };
    }
  };

  bindEvents();
  startTimer();

  /* 이전에 못 보낸 기록(pending)이 있으면 화면이 열릴 때 다시 보낸다. uid 목록도 갱신 */
  function resume() {
    try { drain(); touchRoster(false); } catch (e) {}
  }
  if (document.readyState === 'complete' || document.readyState === 'interactive') setTimeout(resume, 0);
  else window.addEventListener('DOMContentLoaded', function () { setTimeout(resume, 0); });
})();
