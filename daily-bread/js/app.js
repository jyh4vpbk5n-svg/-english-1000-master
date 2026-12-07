/* ============================================================
   Daily Bread — 프리셉트 귀납적 성경공부
   한영 교차 본문 · 단어 뜻/발음 · 지명 3단계 지도 · 마킹 · OIA 노트
   ============================================================ */
(function () {
  'use strict';

  window.__DB_ERRORS = window.__DB_ERRORS || [];
  window.addEventListener('error', function (e) {
    window.__DB_ERRORS.push({ msg: e.message, src: e.filename, line: e.lineno });
  });
  window.addEventListener('unhandledrejection', function (e) {
    window.__DB_ERRORS.push({ msg: String((e.reason && e.reason.message) || e.reason) });
  });

  /* ---------------- constants ---------------- */
  var KEY = 'db.v1.';
  var BOOKS = window.BOOKS || [];
  var PLACES = window.PLACES || [];
  var LEX = window.BIBLE_LEX || {};
  var OFFLINE = window.OFFLINE_BIBLE || {};
  var CTX = window.DBCTX || { books: {}, chapters: {} };
  var DBA = window.DBA || null;
  var HL_COLORS = { yellow: '#f9e39a', pink: '#f6c2cd', blue: '#bcdff0', green: '#c8e2ac' };
  var PRESET_COLOR = { people: 'pink', repeat: 'yellow', place: 'green', contrast: 'blue' };
  var PRESET_PRIORITY = ['repeat', 'contrast', 'place', 'people'];
  var KIND_KO = { city: '도시', region: '지역', country: '나라', water: '물', mountain: '산', island: '섬', valley: '골짜기', garden: '동산', harbor: '항구' };

  var TOOLS = [
    { k: 'hl', color: 'yellow', label: '노랑' },
    { k: 'hl', color: 'pink', label: '분홍' },
    { k: 'hl', color: 'blue', label: '하늘' },
    { k: 'hl', color: 'green', label: '연두' },
    { k: 'sep' },
    { k: 'sym', sym: '△', label: '하나님' },
    { k: 'sym', sym: '✝', label: '예수님' },
    { k: 'sym', sym: '🕊', label: '성령님' },
    { k: 'sym', sym: '♥', label: '사랑' },
    { k: 'sym', sym: '⏰', label: '때' },
    { k: 'sym', sym: '📍', label: '장소' },
    { k: 'sym', sym: '⚡', label: '대조' },
    { k: 'sep' },
    { k: 'erase', label: '지우개' }
  ];

  var QUICK = [
    { nr: 43, ch: 3, label: '요한복음 3' },
    { nr: 40, ch: 5, label: '마태복음 5' },
    { nr: 19, ch: 23, label: '시편 23' },
    { nr: 45, ch: 8, label: '로마서 8' },
    { nr: 23, ch: 53, label: '이사야 53' },
    { nr: 50, ch: 4, label: '빌립보서 4' },
    { nr: 1, ch: 1, label: '창세기 1' },
    { nr: 19, ch: 91, label: '시편 91' },
    { nr: 46, ch: 13, label: '고린도전서 13' }
  ];

  /* ---------------- utils ---------------- */
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  function byNr(nr) { for (var i = 0; i < BOOKS.length; i++) if (BOOKS[i].nr === nr) return BOOKS[i]; return null; }
  function byPlaceId(id) { for (var i = 0; i < PLACES.length; i++) if (PLACES[i].id === id) return PLACES[i]; return null; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function todayStr(d) { d = d || new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function timeStr(d) { d = d || new Date(); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function weekdayKo(d) { return ['일', '월', '화', '수', '목', '금', '토'][d.getDay()]; }
  function todayFullKo(d) {
    d = d || new Date();
    return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) + ' (' + weekdayKo(d) + ')';
  }
  function todayShortKo(d) {
    d = d || new Date();
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + weekdayKo(d) + ')';
  }
  function dateKo(s) {
    var p = s.split('-');
    var w = ['일', '월', '화', '수', '목', '금', '토'];
    var dt = new Date(+p[0], +p[1] - 1, +p[2]);
    return p[0] + '.' + p[1] + '.' + p[2] + ' (' + w[dt.getDay()] + ')';
  }
  function haversine(a, b) {
    var R = 6371, rad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(s));
  }

  var toastTimer;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2200);
  }

  /* ---------------- state ---------------- */
  var state = {
    passage: null,
    view: LS.get(KEY + 'view', 'both'),
    translation: LS.get(KEY + 'translation', 'bsb'),
    tool: null,
    marks: {},
    units: {},
    tokenIndex: {},
    koText: {},
    placeVerses: {},
    preset: { data: null, active: { people: {}, repeat: {}, place: {}, contrast: {} } },
    loading: false
  };
  var cache = {};      // chapter key -> { en:{}, ko:{} }
  var chapterPanelBook = null;

  var reader = $('#reader');

  /* ============================================================
     초기화
     ============================================================ */
  function init() {
    $('#placeCount').textContent = PLACES.length;
    applyTodayDate();
    buildTools();
    buildQuickChips();
    buildBookGrid('ot');
    bindEvents();
    inkWatch();
    setView(state.view, true);
    syncSheetA11y();
    if (!LS.get(KEY + 'hintDismissed', false)) {
      $('#hintbar').classList.add('show');
      setTimeout(function () { $('#hintbar').classList.remove('show'); }, 9000);
    }

    var last = LS.get(KEY + 'last', null);
    if (last && last.customId) {
      var cs = LS.get(KEY + 'custom', []).filter(function (x) { return x.id === last.customId; })[0];
      if (cs) {
        openPassage({ id: cs.id, bookNr: 0, chapter: 0, ref: '붙여넣은 본문 · ' + cs.verses.length + '절', refKo: cs.title, translation: 'CUSTOM', source: 'custom', custom: true, verses: cs.verses, koMissing: !cs.hasKo }, null);
        return;
      }
    }
    if (last && last.bookNum) loadChapter(last.bookNum, last.chapter, last.verse || null);
    else loadChapter(40, 5, null);
  }

  /* ---------------- toolbar ---------------- */
  function buildTools() {
    var wrap = $('#toolsScroll');
    wrap.innerHTML = '<button class="tool dict" data-kind="dict" title="뜻·지도 모드로 돌아가기">✋ 사전</button>' +
      '<button class="tool" data-kind="ink" title="본문 위에 손으로 필기하기">✏️ 필기</button>' +
      '<span class="tool sep"></span>' + TOOLS.map(function (t, i) {
      if (t.k === 'sep') return '<span class="tool sep"></span>';
      if (t.k === 'hl') return '<button class="tool" data-kind="hl" data-color="' + t.color + '">' +
        '<i class="sw ' + t.color + '"></i>' + t.label + '</button>';
      if (t.k === 'erase') return '<button class="tool" data-kind="erase">🧽 ' + t.label + '</button>';
      return '<button class="tool" data-kind="sym" data-sym="' + esc(t.sym) + '">' + t.sym + ' ' + t.label + '</button>';
    }).join('');
  }

  function toolKey(t) {
    if (!t) return '';
    if (t.k === 'hl') return 'hl:' + t.color;
    if (t.k === 'sym') return 'sym:' + t.sym;
    return t.k;
  }

  function setTool(t) {
    if (t && toolKey(t) === toolKey(state.tool)) t = null;
    /* 표시 도구를 고르면 필기 모드는 잠시 물러난다 */
    if (t && ink.on) inkSetMode(false);
    state.tool = t;
    var key = toolKey(t);
    $$('.tool', $('#toolsScroll')).forEach(function (b) {
      if (b.dataset.kind === 'dict') { b.classList.toggle('active', !state.tool && !ink.on); return; }
      if (b.dataset.kind === 'ink') { b.classList.toggle('active', ink.on); return; }
      var bk = b.dataset.kind === 'hl' ? 'hl:' + b.dataset.color
        : b.dataset.kind === 'sym' ? 'sym:' + b.dataset.sym : b.dataset.kind;
      b.classList.toggle('active', bk === key);
    });
    var hint = $('#toolbarHint');
    var bar = $('#toolbar');
    if (ink.on) {
      bar.classList.add('marking');
      hint.innerHTML = '✏️ <b>필기</b> · 본문 위에 손으로 밑줄·동그라미를 그려 보세요. 두 손가락으로 밀면 스크롤돼요.';
      return;
    }
    if (!t) {
      bar.classList.remove('marking');
      hint.innerHTML = '단어를 누르면 뜻과 발음, <b>📍지명</b>을 누르면 3단계 지도가 열려요.';
    } else {
      bar.classList.add('marking');
      if (t.k === 'erase') hint.innerHTML = '🧽 <b>지우개</b> · 지울 단어나 절 번호를 누르세요.';
      else if (t.k === 'hl') hint.innerHTML = '🖍 <b>' + t.label + ' 형광펜</b> · 단어나 절 번호를 누르세요 (다시 누르면 해제)';
      else hint.innerHTML = '<b>' + t.sym + ' ' + t.label + '</b> 표시 · 단어나 절 번호를 누르세요 (다시 누르면 해제)';
    }
  }

  /* ============================================================
     본문 불러오기
     ============================================================ */
  function chapKey(book, ch) { return book.en.toLowerCase().replace(/\s+/g, '-') + '-' + ch; }
  function koreanUnit(book) { return book.nr === 19 ? '편' : '장'; }

  function fetchJSON(url, ms) {
    return new Promise(function (resolve, reject) {
      var ctrl = window.AbortController ? new AbortController() : null;
      var done = false;
      var timer = setTimeout(function () {
        if (done) return; done = true;
        if (ctrl) ctrl.abort();
        reject(new Error('timeout'));
      }, ms || 14000);
      fetch(url, ctrl ? { signal: ctrl.signal } : {}).then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        return r.json();
      }).then(function (d) {
        if (done) return; done = true; clearTimeout(timer); resolve(d);
      }).catch(function (e) {
        if (done) return; done = true; clearTimeout(timer); reject(e);
      });
    });
  }

  function fetchEnglish(book, ch, translation) {
    var url = 'https://bible-api.com/' + encodeURIComponent(book.en + ' ' + ch) + '?translation=' + translation;
    function once() { return fetchJSON(url, 14000).then(function (d) {
      if (!d || !d.verses || !d.verses.length) throw new Error('no verses');
      var map = {};
      d.verses.forEach(function (v) { map[v.verse] = String(v.text || '').replace(/\s+/g, ' ').trim(); });
      return map;
    }); }
    return once().catch(function () { return new Promise(function (r) { setTimeout(r, 900); }).then(once); });
  }

  function fetchKorean(book, ch) {
    var url = 'https://api.getbible.net/v2/korean/' + book.nr + '/' + ch + '.json';
    return fetchJSON(url, 14000).then(function (d) {
      if (!d || !d.verses || !d.verses.length) throw new Error('no verses');
      var map = {};
      d.verses.forEach(function (v) { map[v.verse] = String(v.text || '').replace(/\s+/g, ' ').trim(); });
      return map;
    });
  }

  function setLoading(on) {
    state.loading = on;
    if (on) {
      reader.classList.add('loading');
      reader.innerHTML = '<div class="reader-skel">' +
        '<div class="skel-line s"></div><div class="skel-line"></div><div class="skel-line"></div>' +
        '<div class="skel-line s"></div><div class="skel-line"></div><div class="skel-line"></div>' +
        '<div class="skel-line s"></div><div class="skel-line"></div></div>';
    } else reader.classList.remove('loading');
  }

  function loadChapter(bookNr, ch, verse) {
    var book = byNr(bookNr);
    if (!book) return;
    ch = Math.max(1, Math.min(book.chapters, ch | 0 || 1));
    if (narr.playing || narr.paused) narrStop(true);   // 장을 옮기면 낭독을 바로 멈춘다
    flushDraft();
    closeSheet();
    setLoading(true);

    var key = chapKey(book, ch);
    var translation = state.translation;
    var off = OFFLINE[key];

    var enP, koP, source = 'api';
    if (cache[key] && cache[key][translation]) {
      enP = Promise.resolve(cache[key][translation]);
      koP = cache[key].ko ? Promise.resolve(cache[key].ko) : Promise.reject(new Error('noko'));
    } else if (off && translation === 'bsb') {
      var enMap = {}, koMap = {};
      off.verses.forEach(function (v) { enMap[v[0]] = v[1]; if (v[2]) koMap[v[0]] = v[2]; });
      enP = Promise.resolve(enMap);
      koP = Promise.resolve(koMap);
      source = 'offline';
    } else {
      enP = fetchEnglish(book, ch, translation);
      koP = (off && off.verses.length) ? Promise.resolve((function () {
        var m = {}; off.verses.forEach(function (v) { if (v[2]) m[v[0]] = v[2]; }); return m;
      })()) : fetchKorean(book, ch);
    }

    Promise.allSettled([enP, koP]).then(function (res) {
      var en = res[0].status === 'fulfilled' ? res[0].value : null;
      var ko = res[1].status === 'fulfilled' ? res[1].value : null;
      var koMissing = !ko || !Object.keys(ko).length;

      var usedFallback = false;
      if (source !== 'offline' && off && !en && off.verses.length) {
        en = {}; off.verses.forEach(function (v) { en[v[0]] = v[1]; });
        source = 'offline'; usedFallback = true;
      }
      if (!en && koMissing) {
        setLoading(false);
        showLoadError(book, ch, translation);
        return;
      }
      if (!en) en = {};
      if (!ko) ko = {};
      cache[key] = cache[key] || {};
      cache[key][translation] = en;
      if (!koMissing) cache[key].ko = ko;

      var nums = {};
      Object.keys(en).forEach(function (n) { nums[n] = 1; });
      Object.keys(ko).forEach(function (n) { nums[n] = 1; });
      var list = Object.keys(nums).map(Number).sort(function (a, b) { return a - b; }).map(function (n) {
        return [n, en[n] || '', ko[n] || ''];
      });

      var p = {
        id: key,
        bookNr: bookNr,
        bookKo: book.ko,
        chapter: ch,
        ref: book.en + ' ' + ch,
        refKo: book.ko + ' ' + ch + koreanUnit(book),
        translation: (usedFallback ? 'BSB' : translation.toUpperCase()),
        source: source,
        koMissing: koMissing,
        verses: list
      };
      setLoading(false);
      openPassage(p, verse);
      LS.set(KEY + 'last', { bookNum: bookNr, chapter: ch, verse: verse || null, ts: Date.now() });
    });
  }

  function showLoadError(book, ch, translation) {
    var offlineKeys = Object.keys(OFFLINE).slice(0, 6);
    var chips = offlineKeys.map(function (k) {
      var o = OFFLINE[k];
      return '<button class="chip" data-offkey="' + k + '">' + esc(o.refKo) + '</button>';
    }).join('');
    reader.innerHTML = '<div class="reader-error"><b>본문을 불러오지 못했어요</b>' +
      esc(book.ko + ' ' + ch + '장') + ' 본문을 인터넷에서 가져오지 못했습니다.<br>' +
      '연결을 확인한 뒤 다시 시도해 주세요.' +
      '<div style="margin-top:14px"><button class="btn primary" id="retryLoad">다시 불러오기</button></div>' +
      '<div class="chips" style="justify-content:center;margin-top:16px">' + chips + '</div>' +
      '<p class="tiny" style="margin-top:8px">내장된 본문은 인터넷 없이도 열립니다.</p></div>';
    var btn = $('#retryLoad');
    if (btn) btn.addEventListener('click', function () { loadChapter(book.nr, ch, null); });
    $$('[data-offkey]', reader).forEach(function (b) {
      b.addEventListener('click', function () {
        var o = OFFLINE[b.dataset.offkey];
        var bk = BOOKS.filter(function (x) { return x.en === o.book; })[0];
        if (bk) loadChapter(bk.nr, o.chapter, null);
      });
    });
  }

  function openPassage(p, verse) {
    if (narr.playing || narr.paused) narrStop(true);
    if (state.passage) flushDraft();
    if (ink.ready) inkSaveNow();   // 장을 옮기기 전에 지금 장의 필기를 먼저 저장
    state.passage = p;
    state.marks = LS.get(KEY + 'marks.' + p.id, {});
    state.units = {};
    state.placeVerses = {};
    setTool(null);
    renderPassage();
    applyHeader();
    loadObsMeta();
    loadDraft();
    updateNoteCount();
    updateStudySaved();
    if (verse) {
      setTimeout(function () { goVerse(verse); }, 220);
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  /* 오늘 공부 날짜 · 오늘 기록 저장 여부 */
  function applyTodayDate() {
    var tx = $('#studyDateTx');
    if (tx) tx.textContent = todayFullKo();
    var dd = $('#dockDate');
    if (dd) dd.textContent = '오늘 · ' + todayShortKo();
    updateStudySaved();
  }
  function updateStudySaved() {
    var el = $('#studySaved');
    if (!el) return;
    var p = state.passage;
    if (!p) { el.hidden = true; return; }
    var d = todayStr();
    var has = LS.get(KEY + 'notes', []).some(function (n) { return n.date === d && n.passageId === p.id; });
    el.hidden = !has;
  }

  function applyHeader() {
    var p = state.passage;
    $('#refKo').textContent = p.refKo;
    $('#refEn').textContent = p.ref;
    var badge = $('#srcBadge');
    if (p.custom) {
      badge.textContent = '내 본문 · ' + p.verses.length + '절';
      badge.classList.add('custom');
    } else {
      badge.textContent = p.translation + ' · 개역';
      badge.classList.remove('custom');
    }
  }

  /* ============================================================
     본문 렌더 — 단어 탭 · 지명 인식
     ============================================================ */
  var PLACE_ALIAS = (function () {
    var m = {};
    PLACES.forEach(function (p) {
      p.aliases.forEach(function (a) { if (!m[a]) m[a] = p.id; });
    });
    return m;
  })();

  function tokenize(text) {
    var out = [], i = 0, m;
    var re = /[A-Za-z]+(?:[\u2019'][A-Za-z]+)*(?:-[A-Za-z]+)*/g;
    while ((m = re.exec(text))) {
      if (m.index > i) out.push({ t: 'sep', s: text.slice(i, m.index) });
      out.push({ t: 'word', s: m[0], low: m[0].toLowerCase().replace(/[\u2019']s$/, '') });
      i = m.index + m[0].length;
    }
    if (i < text.length) out.push({ t: 'sep', s: text.slice(i) });
    return out;
  }

  function findPlaceGroups(tokens) {
    var wordPos = [];
    tokens.forEach(function (tk, i) { if (tk.t === 'word') wordPos.push(i); });
    var groups = {}, used = {};
    for (var wi = 0; wi < wordPos.length; wi++) {
      if (used[wi]) continue;
      var found = null;
      for (var len = Math.min(4, wordPos.length - wi); len >= 1; len--) {
        var ok = true;
        for (var k = 0; k < len - 1; k++) {
          var sep = tokens[wordPos[wi + k] + 1];
          if (!sep || sep.t !== 'sep' || !/^[\s\-\u2013\u2014]*$/.test(sep.s)) { ok = false; break; }
        }
        if (!ok) continue;
        var phrase = [];
        for (var j = 0; j < len; j++) phrase.push(tokens[wordPos[wi + j]].low);
        var ph = phrase.join(' ');
        if (PLACE_ALIAS[ph]) { found = { len: len, id: PLACE_ALIAS[ph] }; break; }
      }
      if (found) {
        groups[wordPos[wi]] = { words: found.len, id: found.id };
        for (var u = 0; u < found.len; u++) used[wi + u] = 1;
        wi += found.len - 1;
      }
    }
    return groups;
  }

  function renderEnglish(text, v) {
    var tokens = tokenize(text);
    var groups = findPlaceGroups(tokens);
    var html = '', i = 0, wi = 0;
    var idx = [];
    while (i < tokens.length) {
      var tk = tokens[i];
      var g = groups[i];
      if (tk.t === 'word' && g) {
        var inner = '', plain = '', words = 0, start = i;
        var end = i;
        for (var c = 0; c < g.words; c++) {
          while (end < tokens.length && tokens[end].t !== 'word') end++;
          end++;
        }
        for (var x = start; x < end; x++) {
          inner += esc(tokens[x].s);
          plain += tokens[x].s;
          if (tokens[x].t === 'word') words++;
        }
        var wiStart = wi;
        for (var x2 = start; x2 < end; x2++) {
          if (tokens[x2].t === 'word') idx.push({ w: tokens[x2].low, key: 'p:' + v + '-' + wiStart });
        }
        var key = 'p:' + v + '-' + wi;
        state.units[key] = { text: plain, placeId: g.id };
        html += '<span class="pl" data-v="' + v + '" data-w="' + wi + '" role="button" tabindex="0" aria-label="지명 ' + esc(byPlaceId(g.id).ko) + '">' +
          '<span class="pin" aria-hidden="true">📍</span>' + inner + '</span>';
        wi += words;
        i = end;
      } else if (tk.t === 'word') {
        state.units['w:' + v + '-' + wi] = { text: tk.s };
        idx.push({ w: tk.low, key: 'w:' + v + '-' + wi });
        html += '<span class="wd" data-v="' + v + '" data-w="' + wi + '" role="button" tabindex="0">' + esc(tk.s) + '</span>';
        wi++;
        i++;
      } else {
        html += esc(tk.s);
        i++;
      }
    }
    state.tokenIndex[v] = idx;
    return html;
  }

  function renderPassage() {
    var p = state.passage;
    if (!p) return;
    state.tokenIndex = {};
    state.koText = {};
    var out = [];
    if (p.koMissing) {
      var msg = p.custom
        ? '한글 본문이 없어 <b>영어로만</b> 보여 드립니다. 한글을 함께 붙여넣으면 절마다 교차로 보여 드려요.'
        : '이 장의 한글 본문을 불러오지 못해 <b>영어로만</b> 보여 드립니다.';
      out.push('<div class="hintbar show" style="margin:8px 2px 4px"><span>' + msg + '</span></div>');
    }
    out.push('<div class="page-ornament" aria-hidden="true"><span></span><i>❦</i><span></span></div>');
    p.verses.forEach(function (row) {
      var n = row[0], en = row[1], ko = row[2];
      state.koText[n] = ko || '';
      out.push('<div class="verse" data-v="' + n + '" id="v' + n + '">');
      out.push('<button class="vnum" data-v="' + n + '" aria-label="' + n + '절">' + n + '</button>');
      out.push('<div class="vbody">');
      if (ko) out.push('<p class="ko">' + esc(ko) + '</p>');
      if (en) out.push('<p class="en">' + renderEnglish(en, n) + '</p>');
      else out.push('<p class="en missing">영어 본문이 없습니다.</p>');
      out.push('</div>');
      out.push('<button class="vcard" data-v="' + n + '" aria-label="' + n + '절 말씀 카드 만들기" title="말씀 카드">🃏</button>');
      out.push('</div>');
    });
    if (!p.custom && p.bookNr) {
      var bk = byNr(p.bookNr);
      if (bk) {
        out.push('<div class="page-nav">' +
          '<button class="pn-btn" data-chnav="-1"' + (p.chapter <= 1 ? ' disabled' : '') + '>◀ 이전 장</button>' +
          '<span class="pn-num">' + esc(bk.ko) + ' <b>' + p.chapter + '</b>' + koreanUnit(bk) + '</span>' +
          '<button class="pn-btn" data-chnav="1"' + (p.chapter >= bk.chapters ? ' disabled' : '') + '>다음 장 ▶</button></div>');
      }
    }
    reader.innerHTML = out.join('');
    // 지명 → 절 목록
    Object.keys(state.units).forEach(function (k) {
      if (k.indexOf('p:') !== 0) return;
      var u = state.units[k];
      var vn = +k.split(':')[1].split('-')[0];
      (state.placeVerses[u.placeId] = state.placeVerses[u.placeId] || []).push(vn);
    });
    paintAllMarks();
    renderStudyPanel();
    inkAttach();
  }

  /* ============================================================
     프리셋 자동 분석 · 해석 가이드
     ============================================================ */
  var PRESET_META = {
    people: { icon: '👤', name: '인물', color: 'pink' },
    repeat: { icon: '🔁', name: '반복 핵심어', color: 'yellow' },
    place: { icon: '📍', name: '장소', color: 'green' },
    contrast: { icon: '⚡', name: '대조 표현', color: 'blue' }
  };
  var PRESET_ORDER = ['people', 'repeat', 'place', 'contrast'];

  function refFromTitle(title) {
    var t = String(title || '');
    if (!t) return null;
    var low = t.toLowerCase();
    var best = null;
    BOOKS.forEach(function (b) {
      [b.ko, b.koAbbr, b.en, b.enAbbr].forEach(function (nm) {
        if (!nm || nm.length < 2) return;
        var i = t.indexOf(nm);
        if (i < 0) i = low.indexOf(nm.toLowerCase());
        if (i >= 0 && (!best || nm.length > best.len)) best = { book: b, len: nm.length, idx: i };
      });
    });
    if (!best) return null;
    var after = t.slice(best.idx + best.len);
    var m = after.match(/(\d{1,3})/);
    var ch = m ? parseInt(m[1], 10) : 1;
    ch = Math.max(1, Math.min(best.book.chapters, ch));
    return { book: best.book, chapter: ch };
  }

  function resolveContext(p) {
    var direct = CTX.chapters[p.id];
    if (direct && direct.line) return { line: direct.line, bg: direct.bg || '', guide: direct.guide || null, specific: true };
    var book = null, ch = 0;
    if (p.custom) {
      var r = refFromTitle(p.refKo);
      if (r) { book = r.book; ch = r.chapter; }
    } else if (p.bookNr) {
      book = byNr(p.bookNr); ch = p.chapter;
    }
    if (book) {
      var key = chapKey(book, ch);
      var c2 = CTX.chapters[key];
      if (c2 && c2.line) return { line: c2.line, bg: c2.bg || '', guide: c2.guide || null, specific: true };
      var bl = CTX.books[book.en] || '';
      var head = book.ko + ' ' + ch + koreanUnit(book);
      if (p.custom) head = '붙여넣은 본문 · ' + head;
      return { line: bl ? head + ' · ' + bl : head, bg: '', guide: null, specific: false };
    }
    return { line: p.custom ? '붙여넣은 본문 · 지금 본문을 직접 분석' : (p.refKo || '') + ' · 지금 본문을 직접 분석', bg: '', guide: null, specific: false };
  }

  function renderStudyPanel() {
    var p = state.passage;
    if (!p) return;
    var ctx = resolveContext(p);
    var eb = $('#eraBadge');
    if (eb) {
      if (ctx.line) {
        eb.innerHTML = '<span class="eb-ico" aria-hidden="true">🧭</span><span>' + esc(ctx.line) + '</span>';
        eb.hidden = false;
      } else {
        eb.hidden = true; eb.innerHTML = '';
      }
    }
    var m = DBA ? DBA.analyze(p, state.tokenIndex, state.koText) : null;
    state.preset.data = m;
    state.preset.active = restorePresetActive(m);
    renderPresetChips(m);
    renderGuideBox(ctx, m);
    renderInterpPrompt(ctx, m);
    updateChipStates();
    applyPresetHighlights();
    updatePresetSummary(m);
  }

  function chipHtml(cat, it) {
    var c = PRESET_COLOR[cat];
    var badge = it.count > 1 ? '<i class="pcnt">×' + it.count + '</i>' : '';
    return '<button class="pchip" data-cat="' + cat + '" data-id="' + esc(it.id) + '" title="' + esc(it.ko || it.label) + '">' +
      '<i class="pc-sw ' + c + '"></i><span class="pc-tx">' + esc(it.label) + '</span>' + badge + '</button>';
  }

  function renderPresetChips(m) {
    var body = $('#presetBody');
    if (!body) return;
    if (!m || !m.hasAny) {
      body.innerHTML = '<p class="preset-empty">이 본문에서는 분석할 단어를 찾지 못했어요.</p>';
      $('#presetSummary').textContent = '분석 결과 없음';
      return;
    }
    var html = '';
    PRESET_ORDER.forEach(function (cat) {
      var meta = PRESET_META[cat];
      var list = m[cat] || [];
      html += '<div class="preset-row" data-cat="' + cat + '">' +
        '<div class="pr-label"><i class="rdot ' + meta.color + '"></i><b>' + meta.icon + ' ' + meta.name + '</b>' +
        (list.length ? '<span class="pr-n">' + list.length + '</span>' : '') + '</div>' +
        '<div class="pr-chips">' +
        (list.length ? list.map(function (it) { return chipHtml(cat, it); }).join('') : '<span class="pr-empty">이 장에는 없어요</span>') +
        '</div></div>';
    });
    body.innerHTML = html +
      '<div class="preset-actions">' +
      '<button class="btn small primary" id="presetAll">모두 켜기</button>' +
      '<button class="btn small" id="presetClear">초기화</button>' +
      '<span class="pa-hint">칩을 누르면 본문 전체에 그 색이 칠해져요</span></div>';
    updatePresetSummary(m);
  }

  function activeCount() {
    var n = 0;
    PRESET_ORDER.forEach(function (c) { n += Object.keys(state.preset.active[c]).length; });
    return n;
  }

  function updatePresetSummary(m) {
    var el = $('#presetSummary');
    if (!el) return;
    if (!m || !m.hasAny) { el.textContent = '분석 결과 없음'; el.title = ''; return; }
    var names = [], full = [];
    PRESET_ORDER.forEach(function (c) {
      if (m[c] && m[c].length) {
        names.push(PRESET_META[c].name.replace(' 핵심어', '').replace(' 표현', ''));
        full.push(PRESET_META[c].name + ' ' + m[c].length);
      }
    });
    var n = activeCount();
    el.textContent = names.join(' · ') + (n ? ' · ' + n + '개 켜짐' : '');
    el.title = full.join(' · ') + (n ? ' · ' + n + '개 켜짐' : '');
  }

  function findPresetItem(cat, id) {
    var list = (state.preset.data && state.preset.data[cat]) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* ---------------- 켜 둔 칩 · 내 마킹 → 관찰 요약 ---------------- */
  var SUM_LABEL = { people: '인물', repeat: '반복 핵심어', place: '장소', contrast: '대조' };
  var HL_KO = { yellow: '노랑', pink: '분홍', blue: '하늘', green: '연두' };
  var HL_ORDER = ['yellow', 'pink', 'blue', 'green'];

  function symLabel(sym) {
    for (var i = 0; i < TOOLS.length; i++) {
      var t = TOOLS[i];
      if (t.k === 'sym' && t.sym === sym) return t.sym + t.label;
    }
    return sym;
  }

  function verseRef(v) {
    var p = state.passage;
    if (p && p.chapter) return p.chapter + ':' + v;
    if (p && p.refKo) {
      var mm = String(p.refKo).match(/(\d+)\s*장/);
      if (mm) return mm[1] + ':' + v;
    }
    return v + '절';
  }

  function buildMarkSummary() {
    var groups = [], byLabel = {};
    function bucket(label, rank) {
      if (!byLabel[label]) { byLabel[label] = { label: label, rank: rank, items: [] }; groups.push(byLabel[label]); }
      return byLabel[label];
    }
    Object.keys(state.marks).forEach(function (key) {
      var mk = state.marks[key];
      if (!mk) return;
      var v = 0, idx = 0, word = '';
      if (key.indexOf('v:') === 0) {
        v = +key.slice(2) || 0;
      } else {
        var xy = (key.split(':')[1] || '').split('-');
        v = +xy[0] || 0;
        idx = +xy[1] || 0;
        var u = state.units[key];
        word = u && u.text ? u.text : '';
      }
      var txt = verseRef(v) + (word ? ' ' + word : '');
      function push(label, rank) {
        var b = bucket(label, rank);
        for (var i = 0; i < b.items.length; i++) if (b.items[i].txt === txt) return;
        b.items.push({ v: v, idx: idx, txt: txt });
      }
      if (mk.sym) push(symLabel(mk.sym), (function () {
        for (var i = 0; i < TOOLS.length; i++) if (TOOLS[i].k === 'sym' && TOOLS[i].sym === mk.sym) return i;
        return 90;
      })());
      if (mk.hl) push(HL_KO[mk.hl] || mk.hl, 20 + Math.max(0, HL_ORDER.indexOf(mk.hl)));
    });
    if (!groups.length) return '';
    groups.sort(function (a, b) { return a.rank - b.rank; });
    return groups.map(function (g) {
      g.items.sort(function (a, b) { return a.v - b.v || a.idx - b.idx; });
      var shown = g.items.slice(0, 8).map(function (x) { return x.txt; });
      var more = g.items.length - shown.length;
      return g.label + ': ' + shown.join(', ') + (more > 0 ? ' 외 ' + more + '개' : '');
    }).join(' / ');
  }

  function buildObservationSummary() {
    var lines = [];
    var m = state.preset.data;
    if (m) {
      PRESET_ORDER.forEach(function (cat) {
        var ids = Object.keys(state.preset.active[cat] || {});
        if (!ids.length) return;
        var items = ids.map(function (id) { return findPresetItem(cat, id); })
          .filter(function (it) { return !!it; });
        if (!items.length) return;
        items.sort(function (a, b) {
          return (b.count || 0) - (a.count || 0) || String(a.label).localeCompare(String(b.label));
        });
        lines.push('[' + SUM_LABEL[cat] + '] ' + items.map(function (it) {
          return it.label + (it.count ? ' (×' + it.count + ')' : '');
        }).join(', '));
      });
    }
    var marks = buildMarkSummary();
    if (marks) lines.push('[내 마킹] ' + marks);
    return lines.join('\n');
  }

  function presetActiveKey() { return KEY + 'preset.' + (state.passage ? state.passage.id : 'none'); }
  function savePresetActive() { if (state.passage) LS.set(presetActiveKey(), state.preset.active); }
  function restorePresetActive(m) {
    var saved = LS.get(presetActiveKey(), null);
    var out = { people: {}, repeat: {}, place: {}, contrast: {} };
    if (!saved) return out;
    PRESET_ORDER.forEach(function (cat) {
      Object.keys(saved[cat] || {}).forEach(function (id) {
        if (findPresetItem(cat, id)) out[cat][id] = 1;
      });
    });
    return out;
  }

  function matchNeedles(item) {
    var out = {};
    var idx = state.tokenIndex;
    (item.needles || []).forEach(function (ph) {
      if (!ph || !ph.length) return;
      for (var v in idx) {
        var units = idx[v], words = [], i;
        for (i = 0; i < units.length; i++) words.push(units[i].w);
        for (var s = 0; s <= words.length - ph.length; s++) {
          var ok = true;
          for (var k = 0; k < ph.length; k++) if (words[s + k] !== ph[k]) { ok = false; break; }
          if (ok) for (var k2 = 0; k2 < ph.length; k2++) out[units[s + k2].key] = 1;
        }
      }
    });
    return out;
  }

  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function paintKoreanPresets() {
    var m = state.preset.data;
    if (!m) return;
    var map = {};
    ['people', 'contrast', 'place', 'repeat'].forEach(function (cat) {
      var color = PRESET_COLOR[cat];
      Object.keys(state.preset.active[cat] || {}).forEach(function (id) {
        var item = findPresetItem(cat, id);
        if (!item) return;
        (item.koN || []).forEach(function (n) { if (n && !map[n]) map[n] = color; });
      });
    });
    var keys = Object.keys(map).sort(function (a, b) { return b.length - a.length; });
    var re = keys.length ? new RegExp('(' + keys.map(escRe).join('|') + ')', 'g') : null;
    $$('.verse', reader).forEach(function (vel) {
      var ko = vel.querySelector('.ko');
      if (!ko) return;
      var txt = state.koText[vel.dataset.v] || '';
      if (!re) { ko.textContent = txt; return; }
      ko.innerHTML = esc(txt).replace(re, function (m0) {
        return '<span class="phk ph-' + (map[m0] || 'yellow') + '">' + m0 + '</span>';
      });
    });
  }

  function applyPresetHighlights() {
    var m = state.preset.data;
    if (!m) return;
    var colorOf = {};
    PRESET_PRIORITY.forEach(function (cat) {
      var color = PRESET_COLOR[cat];
      Object.keys(state.preset.active[cat] || {}).forEach(function (id) {
        var item = findPresetItem(cat, id);
        if (!item) return;
        var keys = matchNeedles(item);
        Object.keys(keys).forEach(function (k) { colorOf[k] = color; });
      });
    });
    $$('.wd,.pl', reader).forEach(function (el) {
      var k = unitKeyFromEl(el);
      el.classList.remove('ph-pink', 'ph-yellow', 'ph-blue', 'ph-green');
      if (colorOf[k]) el.classList.add('ph-' + colorOf[k]);
    });
    paintKoreanPresets();
  }

  function updateChipStates() {
    $$('#presetBody .pchip').forEach(function (b) {
      var acts = state.preset.active[b.dataset.cat] || {};
      b.classList.toggle('on', !!acts[b.dataset.id]);
    });
  }

  function togglePreset(cat, id) {
    var acts = state.preset.active[cat];
    if (!acts) return;
    if (acts[id]) delete acts[id]; else acts[id] = 1;
    updateChipStates();
    applyPresetHighlights();
    updatePresetSummary(state.preset.data);
    savePresetActive();
    refreshObservationAuto();
  }

  function setAllPresets(on) {
    var m = state.preset.data;
    if (!m) return;
    PRESET_ORDER.forEach(function (cat) {
      state.preset.active[cat] = {};
      if (on) (m[cat] || []).forEach(function (it) { state.preset.active[cat][it.id] = 1; });
    });
    updateChipStates();
    applyPresetHighlights();
    updatePresetSummary(m);
    savePresetActive();
    refreshObservationAuto();
    toast(on ? '프리셋 색깔을 모두 켰어요' : '하이라이트를 초기화했어요');
  }

  function guideRow(label, text) {
    if (!text) return '';
    return '<div class="gb-sec"><b>' + label + '</b><p>' + esc(text) + '</p></div>';
  }

  function renderGuideBox(ctx, m) {
    var box = $('#guideBox');
    if (!box) return;
    if (!DBA) { box.hidden = true; return; }
    var g = ctx.guide || DBA.autoGuide(m || { people: [], repeats: [], places: [], contrasts: [] }, ctx);
    if (!g) { box.hidden = true; return; }
    box.hidden = false;
    var auto = !ctx.guide;
    var q = (g.q || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');
    box.innerHTML =
      '<div class="gb-head"><span class="gb-ico">📖</span><b>이 장의 해석 가이드</b>' +
      '<span class="gb-tag' + (auto ? '' : ' solid') + '">' + (auto ? '자동 분석' : '장별 맞춤') + '</span>' +
      '<button class="gb-fold" id="gbFold" aria-expanded="true">접기</button></div>' +
      (ctx.bg ? '<p class="gb-bg">' + esc(ctx.bg) + '</p>' : '') +
      '<div class="gb-body" id="gbBody">' +
      guideRow('① 핵심 주제', g.theme) +
      guideRow('② 대조·반복이 말하는 메시지', g.pattern) +
      guideRow('③ 하나님 / 예수님은 어떤 분으로 드러나는가', g.god) +
      (q ? '<div class="gb-sec gb-q"><b>④ 묵상 질문</b><ol>' + q + '</ol></div>' : '') +
      '</div>';
  }

  /* ============================================================
     ② 해석 탭 — 이 장에서 살펴볼 구체적 해석 질문
     · 장별 가이드(context.js)의 질문과 달리, 지금 본문에서 실제로 반복되는
       영어 표현·대조 쌍을 콕 집어 질문을 만든다. 내장 40개 장이 아니어도 동작.
     ============================================================ */
  var CIRCLED = ['①', '②', '③', '④'];

  /* 단어의 한글 뜻 (내장 성경 사전 → 기초 영한 사전 순) */
  function koGloss(word) {
    var w = String(word || '').toLowerCase();
    if (!w) return '';
    var mean = '';
    var e = LEX[w];
    if (e && e.m) mean = String(e.m);
    if (!mean && window.LOOKUP_WORD) {
      try {
        var r = window.LOOKUP_WORD(w);
        if (r && r.mean) mean = String(r.mean);
      } catch (err) {}
    }
    if (!mean) return '';
    if (mean.indexOf(' / ') >= 0) {
      var segs = mean.split(' / ');
      var pick = segs.filter(function (s) { return /^명\s/.test(s); })[0] || segs[0];
      mean = pick;
    }
    mean = mean.replace(/^(명|형|동|부|전|접|대|감|수|조|의|관|대명)\s+/, '');
    mean = mean.split(/[\/,;·]/)[0].trim();
    return mean;
  }

  function kwText(term, gloss) {
    var t = '<b class="ip-kw">' + esc(dispTerm(term)) + '</b>';
    if (gloss) t += '(' + esc(gloss) + ')';
    return '‘' + t + '’';
  }

  /* 하나님·예수님 호칭은 대문자로 보여 준다 */
  var PROPER_TERMS = { god: 'God', lord: 'Lord', jesus: 'Jesus', christ: 'Christ', spirit: 'Spirit', satan: 'Satan' };
  function dispTerm(w) {
    var s = String(w || '');
    return PROPER_TERMS[s.toLowerCase()] || s;
  }

  /* 절 안에서 반복되는 3~5단어 표현 찾기 (예: according to their kinds) */
  function repeatedPhrase(passage, model) {
    if (!passage || !passage.verses) return null;
    var tops = {};
    var reps = ((model && model.repeats) || []).slice(0, 6);
    reps.forEach(function (r) { tops[r.label] = 1; });
    if (!reps.length) return null;
    var STOP = (DBA && DBA.stopwords) || {};
    function content(w) { return w.length >= 3 && !STOP[w] && !/^\d+$/.test(w); }
    var counts = {};
    passage.verses.forEach(function (row) {
      var ws = String(row[1] || '').toLowerCase()
        .replace(/[\u2019']s\b/g, '')
        .replace(/[^a-z'\- ]+/g, ' ')
        .split(/\s+/).filter(Boolean);
      for (var n = 6; n >= 3; n--) {
        for (var i = 0; i + n <= ws.length; i++) {
          var ph = ws.slice(i, i + n);
          if (!content(ph[n - 1])) continue;   // 표현은 핵심어로 끝나야 함
          var key = ph.join(' ');
          counts[key] = (counts[key] || 0) + 1;
        }
      }
    });
    var best = null;
    Object.keys(counts).forEach(function (k) {
      var c = counts[k];
      if (c < 3) return;
      var ws = k.split(' ');
      if (!ws.some(function (w) { return tops[w] && content(w); })) return;
      var score = c * ws.length;
      if (!best || score > best.score || (score === best.score && ws.length > best.words)) {
        best = { text: k, count: c, words: ws.length, score: score };
      }
    });
    return best;
  }

  function needleCount(model, needles) {
    var seqByV = (model && model.seqByV) || {};
    var n = 0;
    Object.keys(seqByV).forEach(function (v) {
      var seq = seqByV[v] || [];
      (needles || []).forEach(function (ph) {
        for (var i = 0; i + ph.length <= seq.length; i++) {
          var ok = true;
          for (var k = 0; k < ph.length; k++) if (seq[i + k] !== ph[k]) { ok = false; break; }
          if (ok) { n++; i += ph.length - 1; }
        }
      });
    });
    return n;
  }

  function interpQuestions(ctx, model, passage) {
    var out = [];
    var reps = ((model && model.repeats) || []).filter(function (r) { return r.count >= 2; });
    var cons = (model && model.contrasts) || [];

    /* ① 반복: 실제 반복 표현과 횟수를 그대로 보여 준다 */
    var phrase = repeatedPhrase(passage, model);
    if (phrase) {
      var pw = phrase.text.split(' ');
      var last = pw[pw.length - 1];
      var second = reps.filter(function (r) { return r.label !== last; })[0];
      var tail = second ? ' ' + kwText(second.label, koGloss(second.label)) + ' ' + second.count + '회도 함께 눈여겨보세요.' : '';
      var pg = phrase.words <= 4 ? koGloss(last) : '';
      out.push(kwText(phrase.text, pg) + ' ' + phrase.count + '회가 반복됩니다.' + tail +
        ' 이 표현이 되풀이될 때마다 무엇이 강조되는지 적어 보세요.');
    } else if (reps.length) {
      var named = reps.slice(0, 2).map(function (r) {
        return kwText(r.label, koGloss(r.label)) + ' ' + r.count + '회';
      }).join(', ');
      out.push(named + '가 반복됩니다. 이 단어들이 문맥마다 어떤 뜻으로 쓰이며, 반복될수록 무엇이 강조되는지 적어 보세요.');
    }

    /* ② 대조: 실제 대조 쌍/접속사의 횟수를 밝힌다 */
    if (cons.length) {
      /* ‘들었으나 → 이르노니’ 같은 수사적 대조 → 대조 쌍 → 그 밖의 접속사 순으로 고른다 */
      var c = cons.filter(function (x) { return x.id === 'heard-tell'; })[0] ||
              cons.filter(function (x) { return x.pair; })[0] || cons[0];
      if (c.pair) {
        var en = '';
        if (c.needles && model && model.seqByV) {
          var hits = c.needles.map(function (ph) { return { w: ph.join(' '), n: needleCount(model, [ph]) }; })
            .filter(function (x) { return x.n > 0; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 2);
          if (hits.length) en = ' <span class="ip-en">(' + hits.map(function (x) { return esc(x.w) + ' ' + x.n + '회'; }).join(' / ') + ')</span>';
        }
        out.push(kwText(c.label) + '의 대조가 이 장에 드러납니다.' + en +
          ' 갈라지는 두 편은 각각 무엇을 뜻하며, 본문은 어느 쪽을 권하나요?');
      } else {
        out.push(kwText(c.label, koGloss(c.label)) + ' ' + c.count + '회 — 이 말이 앞뒤 문장을 갈라놓습니다.' +
          ' 무엇과 무엇이 대조되며, 강조되는 쪽은 어느 쪽인가요?');
      }
    }

    /* ③ 이 장만의 질문: 장별 가이드 질문 → 자동 질문 */
    var gq = ((ctx && ctx.guide && ctx.guide.q) || []).slice();
    if (gq.length) out.push(esc(gq[0]));
    else if (model) out.push(esc((DBA.autoGuide(model, ctx || {}).q || [])[0] || ''));

    /* 질문이 하나뿐이면 보충 */
    if (out.length < 2) {
      if (gq.length > 1) out.push(esc(gq[1]));
      else out.push('이 장에서 하나님(또는 예수님)이 하시는 말과 행동은 무엇이며, 그것이 그분을 어떤 분으로 보여 주나요?');
    }
    return out.slice(0, 3);
  }

  function renderInterpPrompt(ctx, model) {
    var box = $('#intPrompt');
    var list = $('#intPromptList');
    if (!box || !list) return;
    var p = state.passage;
    var qs = interpQuestions(ctx || {}, model, p);
    if (!qs.length) { box.hidden = true; list.innerHTML = ''; return; }
    box.hidden = false;
    list.innerHTML = qs.map(function (q, i) {
      return '<li><i aria-hidden="true">' + (CIRCLED[i] || '·') + '</i><span>' + q + '</span></li>';
    }).join('');
    var ref = $('#intPromptRef');
    if (ref) ref.textContent = (p && (p.refKo || p.ref)) ? (p.refKo || p.ref) : '';
    var fold = LS.get(KEY + 'ipFold', false) === true;
    box.classList.toggle('folded', fold);
    var fb = $('#ipFold');
    if (fb) { fb.textContent = fold ? '펼치기' : '접기'; fb.setAttribute('aria-expanded', fold ? 'false' : 'true'); }
  }

  /* ============================================================
     마킹
     ============================================================ */
  function unitKeyFromEl(el) {
    var kind = el.classList.contains('pl') ? 'p' : 'w';
    return kind + ':' + el.dataset.v + '-' + el.dataset.w;
  }

  function paintUnit(el) {
    var key = unitKeyFromEl(el);
    ['yellow', 'pink', 'blue', 'green'].forEach(function (c) { el.classList.remove('hl-' + c); });
    $$(':scope > .sym', el).forEach(function (n) { n.remove(); });
    var m = state.marks[key];
    if (!m) return;
    if (m.hl) el.classList.add('hl-' + m.hl);
    if (m.sym) {
      var s = document.createElement('sup');
      s.className = 'sym';
      s.textContent = m.sym;
      el.appendChild(s);
    }
  }

  function paintVerse(v) {
    var el = reader.querySelector('.verse[data-v="' + v + '"]');
    if (!el) return;
    var m = state.marks['v:' + v];
    el.classList.toggle('vmark', !!(m && (m.hl || m.sym)));
    el.style.setProperty('--vcolor', (m && m.hl) ? HL_COLORS[m.hl] : 'var(--gold)');
    var num = el.querySelector('.vnum');
    $$('.sym', num).forEach(function (n) { n.remove(); });
    if (m && m.sym) {
      var s = document.createElement('sup');
      s.className = 'sym';
      s.textContent = m.sym;
      num.appendChild(s);
    }
  }

  function paintKey(key) {
    if (key.indexOf('v:') === 0) { paintVerse(+key.slice(2)); return; }
    var parts = key.split(':');
    var xy = parts[1].split('-');
    var sel = '.' + (parts[0] === 'p' ? 'pl' : 'wd') + '[data-v="' + xy[0] + '"][data-w="' + xy[1] + '"]';
    var el = reader.querySelector(sel);
    if (el) paintUnit(el);
  }

  function paintAllMarks() {
    Object.keys(state.marks).forEach(paintKey);
  }

  function markKey(key, mode, value) {
    var m = state.marks[key] || {};
    if (mode === 'erase') delete state.marks[key];
    else if (mode === 'hl') { if (m.hl === value) delete m.hl; else m.hl = value; }
    else if (mode === 'sym') { if (m.sym === value) delete m.sym; else m.sym = value; }
    if (m.hl || m.sym) state.marks[key] = m; else delete state.marks[key];
    LS.set(KEY + 'marks.' + state.passage.id, state.marks);
    paintKey(key);
    refreshObservationAuto();
    return state.marks[key] || null;
  }

  function applyCurrentTool(key) {
    var t = state.tool;
    if (!t) return false;
    if (t.k === 'erase') markKey(key, 'erase');
    else if (t.k === 'hl') markKey(key, 'hl', t.color);
    else markKey(key, 'sym', t.sym);
    return true;
  }

  /* ============================================================
     단어 사전
     ============================================================ */
  function lexHit(w) {
    var e = LEX[w];
    if (!e) return null;
    return { head: w, pos: e.p, mean: e.m, note: e.n || '', src: 'lex' };
  }

  /* 영어 변화형 → 원형 후보 (hovering→hover, created→create, heavens→heaven …) */
  function lemmaCands(s) {
    var out = [];
    function add(x) { if (x && x.length > 1 && out.indexOf(x) < 0) out.push(x); }
    if (/ies$/.test(s)) add(s.slice(0, -3) + 'y');
    if (/ied$/.test(s)) add(s.slice(0, -3) + 'y');
    if (/ily$/.test(s)) add(s.slice(0, -3) + 'y');
    if (/es$/.test(s)) add(s.slice(0, -2));
    if (/s$/.test(s)) add(s.slice(0, -1));
    if (/ing$/.test(s)) {
      var a = s.slice(0, -3);
      add(a + 'e'); add(a);
      if (/ee$/.test(a)) add(a.slice(0, -1));
      if (a.length > 2 && a[a.length - 1] === a[a.length - 2]) add(a.slice(0, -1));
    }
    if (/ed$/.test(s)) {
      var b = s.slice(0, -2);
      add(b + 'e'); add(b);
      if (b.length > 2 && b[b.length - 1] === b[b.length - 2]) add(b.slice(0, -1));
    }
    if (/ly$/.test(s)) { add(s.slice(0, -2) + 'e'); add(s.slice(0, -2)); }
    if (/er$/.test(s)) { add(s.slice(0, -2) + 'e'); add(s.slice(0, -2)); }
    if (/est$/.test(s)) { add(s.slice(0, -3) + 'e'); add(s.slice(0, -3)); }
    if (s.length > 3 && s.charAt(s.length - 1) === s.charAt(s.length - 2)) add(s.slice(0, -1));
    return out;
  }

  function lookup(text) {
    var raw = String(text || '').trim();
    var low = raw.toLowerCase().replace(/[\u2019]/g, "'").replace(/'s$/, '').replace(/[^a-z'-]/g, '');
    if (!low) return null;
    var hit = lexHit(low);
    if (hit) return { head: raw, pos: hit.pos, mean: hit.mean, note: hit.note, src: 'lex' };

    var cands = lemmaCands(low);
    for (var i = 0; i < cands.length; i++) {
      var h = lexHit(cands[i]);
      if (h) return { head: cands[i], pos: h.pos, mean: h.mean, note: h.note, src: 'lex' };
    }
    if (window.LOOKUP_WORD) {
      var r = null;
      try { r = window.LOOKUP_WORD(raw); } catch (e) {}
      if (r) return { head: r.head || raw, pos: r.pos, mean: r.mean, note: r.note || '', src: 'base' };
      for (var j = 0; j < cands.length; j++) {
        try { r = window.LOOKUP_WORD(cands[j]); } catch (e2) { r = null; }
        if (r) return { head: r.head || cands[j], pos: r.pos, mean: r.mean, note: r.note || '', src: 'base' };
      }
    }
    return null;
  }

  /* 내장 사전에 없을 때: 영영 사전(api.dictionaryapi.dev)으로 빈 화면을 막는다 */
  var lookupSeq = 0;
  function fetchExternalWord(word) {
    var w = String(word || '').toLowerCase().replace(/[\u2019]/g, "'").replace(/'s$/, '').replace(/[^a-z'-]/g, '');
    if (!w) return;
    var seq = lookupSeq;
    fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(w)).then(function (r) {
      if (!r.ok) throw new Error('http');
      return r.json();
    }).then(function (d) {
      if (seq !== lookupSeq) return;
      var entry = d && d[0];
      if (!entry) throw new Error('none');
      var lines = [];
      var ex = '';
      (entry.meanings || []).slice(0, 2).forEach(function (m) {
        var defs = (m.definitions || []).slice(0, 2).map(function (x) { return x.definition; }).filter(Boolean);
        if (!defs.length) return;
        lines.push((m.partOfSpeech ? m.partOfSpeech + '. ' : '') + defs.join(' / '));
        if (!ex && m.definitions && m.definitions[0] && m.definitions[0].example) ex = m.definitions[0].example;
      });
      if (!lines.length) throw new Error('none');
      $('#wPos').textContent = '영영 사전';
      $('#wMean').textContent = lines[0];
      var note = $('#wNote');
      if (lines[1] || ex) {
        note.textContent = (lines[1] ? lines[1] : '') + (ex ? (lines[1] ? ' · ' : '') + '예: ' + ex : '');
        note.hidden = false;
      }
    }).catch(function () {
      if (seq !== lookupSeq) return;
      $('#wMean').textContent = '사전에서 뜻을 찾지 못했어요. 고유명사(인명·지명)일 수 있습니다.';
    });
  }

  /* ============================================================
     말씀 듣기 — 자연스러운 성경 낭독
     · 내장 본문은 미리 만들어 둔 신경망 음성 낭독(ko-KR-SunHi · en-US-Jenny)을
       재생한다. 절마다 시작 시각이 들어 있어 절 표시·절 이동이 정확하다.
     · 오디오가 없는 본문(온라인에서 불러온 장)은 기기 음성(Web Speech) 중
       가장 자연스러운 목소리를 골라 읽는다.
     ============================================================ */
  var MP_ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.6" y="5" width="3.7" height="14" rx="1.3"/><rect x="13.7" y="5" width="3.7" height="14" rx="1.3"/></svg>';
  var MP_ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.2 5.2c0-.7.8-1.1 1.4-.7l9 6.6c.5.4.5 1.1 0 1.5l-9 6.6c-.6.4-1.4.1-1.4-.7z"/></svg>';
  var narr = {
    mode: 'audio',            // 'audio' | 'tts'
    segs: [], seg: null, i: -1,
    items: [],                // tts 모드 문장 목록
    playing: false, paused: false,
    rate: 1, token: 0, curV: 0, total: 0, pos: 0, kick: null,
    els: {}, timer: null
  };
  var AUDIO_IDX = null, audioIdxP = null;
  var AUDIO_V = '20261207g';   // 낭독 오디오 캐시 버스터 (음성 재생성 시 함께 올린다)

  /* ---- 재생 위치 추정 -------------------------------------------------
     화면의 절·진행 막대는 모두 이 위치 하나에서 계산한다(누적 상태 없음).
     · 평소에는 오디오 요소의 currentTime 을 그대로 쓴다.
     · currentTime 이 0.7초 넘게 멈춰 있는데 소리는 계속 나면(아이폰에서 긴
       파일을 읽을 때 시계가 멈추는 경우가 있다) 마지막 값 + 실제 경과 시간으로
       이어서 계산한다.
     · currentTime 이 다시 움직이면 즉시 그 값으로 되돌린다. ------------------ */
  var nowMs = (window.performance && performance.now)
    ? function () { return performance.now(); }
    : function () { return Date.now(); };
  var posWatch = { raw: -1, at: 0, pos: 0 };

  function posReset(t) {
    posWatch.raw = (t === null || t === undefined) ? -1 : t;
    posWatch.at = nowMs();
    posWatch.pos = (t === null || t === undefined) ? 0 : t;
  }

  function narrPos(a) {
    var raw = a.currentTime || 0;
    var now = nowMs();
    if (posWatch.raw < 0 || Math.abs(raw - posWatch.raw) > 0.03) {
      posWatch.raw = raw; posWatch.at = now; posWatch.pos = raw;
      return raw;
    }
    if (now - posWatch.at > 700 && !a.paused && !a.seeking && a.readyState >= 3) {
      var est = posWatch.raw + (now - posWatch.at) / 1000 * narr.rate;
      if (est > posWatch.pos) posWatch.pos = est;
    }
    return Math.max(raw, posWatch.pos);
  }

  function loadAudioIndex() {
    if (audioIdxP) return audioIdxP;
    audioIdxP = fetch('audio/tts/index.json?v=' + AUDIO_V, { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .catch(function () { return {}; })
      .then(function (j) { AUDIO_IDX = j || {}; return AUDIO_IDX; });
    return audioIdxP;
  }
  loadAudioIndex();

  function narrEl(lang) {
    var k = lang === 'en' ? 'en' : 'ko';
    if (!narr.els[k]) {
      var a = new Audio();
      a.preload = 'auto';
      a.setAttribute('playsinline', '');
      a.setAttribute('webkit-playsinline', '');
      /* 아이폰·카톡 인앱 브라우저는 문서에 붙지 않은 오디오 요소를 무음으로
         다루는 경우가 있어 화면 밖에 붙여 둔다. */
      a.style.cssText = 'position:fixed;left:-100px;bottom:-100px;width:1px;height:1px;opacity:0;pointer-events:none';
      try { (document.body || document.documentElement).appendChild(a); } catch (e) {}
      a.addEventListener('ended', function () { if (narr.playing && narr.seg && narr.seg.lang === k) narrPlay(narr.i + 1); });
      a.addEventListener('loadeddata', function () { narrTick(); });
      a.addEventListener('timeupdate', function () { if (narr.seg && narr.seg.lang === k) narrTick(); });
      a.addEventListener('seeking', function () { posReset(a.currentTime); });
      a.addEventListener('waiting', function () { posReset(a.currentTime); });
      /* 전화 수신·오디오 세션 회수 등으로 요소가 저절로 멈추면
         '읽는 중'만 띄운 채 소리가 없는 상태를 두지 않는다. */
      a.addEventListener('pause', function () {
        if (narr.mode !== 'audio' || !narr.playing || narr.paused) return;
        if (!narr.seg || narr.seg.lang !== k) return;
        setTimeout(function () {
          if (narr.playing && !narr.paused && narr.seg && narr.seg.lang === k &&
              a.paused && !a.seeking && a.readyState >= 3) {
            narr.playing = false;
            narr.paused = true;
            narrTimerStop();
            updateNarrUI();
            toast('낭독이 멈췄어요. ▶ 이어 듣기를 눌러 주세요.');
          }
        }, 500);
      });
      a.addEventListener('error', function () {
        if (narr.mode === 'audio' && narr.seg && narr.seg.lang === k && (narr.playing || narr.paused)) {
          var v = narr.seg.v;
          narr.playing = false;
          narr.paused = false;
          narrTimerStop();
          ttsStart(v);
        }
      });
      narr.els[k] = a;
    }
    return narr.els[k];
  }

  /* 절 목록 → 재생 구간 (보기 모드에 맞춰 한글 → 영어 순서) */
  function narrSegsFor() {
    var p = state.passage;
    if (!p || !AUDIO_IDX) return null;
    var m = AUDIO_IDX[p.id];
    if (!m) return null;
    var order = state.view === 'ko' ? ['ko'] : state.view === 'en' ? ['en'] : ['ko', 'en'];
    var out = [];
    order.forEach(function (lang) {
      var t = m[lang];
      if (!t || !t.v || !t.v.length) return;
      t.v.forEach(function (row, k) {
        out.push({
          lang: lang,
          v: row[0],
          start: row[1],
          end: k + 1 < t.v.length ? t.v[k + 1][1] : t.dur,
          src: 'audio/tts/' + t.src + '?v=' + AUDIO_V
        });
      });
    });
    if (!out.length) return null;
    if (order.length > 1) out.sort(function (a, b) { return a.v - b.v || (a.lang === 'ko' ? -1 : 1); });
    return out;
  }

  function narrHighlight(v) {
    $$('#reader .verse.narr-cur').forEach(function (el) { el.classList.remove('narr-cur'); });
    var el = reader.querySelector('.verse[data-v="' + v + '"]');
    if (!el) return;
    el.classList.add('narr-cur');
    try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    catch (e) { try { el.scrollIntoView(false); } catch (e2) {} }
  }

  function narrStatText() {
    if (!narr.playing && !narr.paused) return '';
    var s = narr.paused ? (narr.curV + '절에서 멈춤') : (narr.curV + '절 듣는 중');
    if (narr.mode === 'tts') s += ' · 기기 음성';
    return s;
  }

  function narrStatusFull() {
    if (narr.paused) return narr.curV + '절에서 멈췄어요';
    if (!narr.playing) return '';
    return narr.curV + '절을 읽는 중' + (narr.mode === 'tts' ? ' · 기기 음성' : '');
  }

  function updateNarrUI() {
    var active = !!(narr.playing || narr.paused);
    var row = $('#narrRow');
    var play = $('#btnNarrPlay');
    if (play) {
      var tx = play.querySelector('.nb-tx');
      if (tx) tx.textContent = narr.paused ? '이어 듣기' : '말씀 듣기';
      play.classList.toggle('on', !!narr.playing);
      play.setAttribute('aria-pressed', narr.playing ? 'true' : 'false');
    }
    if (row) row.classList.toggle('active', active);
    var pause = $('#btnNarrPause');
    var stop = $('#btnNarrStop');
    if (pause) {
      pause.disabled = !narr.playing;
      pause.classList.toggle('on', !!narr.paused);
    }
    if (stop) stop.disabled = !active;
    var stat = $('#narrStat');
    if (stat) stat.textContent = narrStatusFull();

    /* 화면 아래 떠 있는 미니 컨트롤 */
    var mp = $('#miniPlayer');
    if (mp) {
      mp.hidden = !active;
      document.body.classList.toggle('narrating', active);
    }
    var tgl = $('#mpToggle');
    if (tgl) {
      tgl.innerHTML = narr.paused ? MP_ICON_PLAY : MP_ICON_PAUSE;
      tgl.setAttribute('aria-label', narr.paused ? '이어 듣기' : '일시정지');
      tgl.classList.toggle('resume', !!narr.paused);
    }
    var mref = $('#mpVerse');
    if (mref) mref.textContent = (narr.curV || 1) + '절';
    var mstat = $('#mpStat');
    if (mstat) mstat.textContent = active ? narrStatText() : '';
    updateMiniProgress();
  }

  function updateMiniProgress() {
    var fill = $('#mpFill');
    if (!fill) return;
    var pct = 0;
    if (narr.mode === 'audio' && narr.segs.length && narr.total) {
      var done = 0;
      for (var k = 0; k < narr.i && k < narr.segs.length; k++) done += narr.segs[k].len;
      var seg = narr.seg;
      var cur = 0;
      if (seg) cur = Math.max(0, Math.min(seg.end - seg.start, (narr.pos || seg.start) - seg.start));
      pct = ((done + cur) / narr.total) * 100;
    } else if (narr.items.length) {
      pct = ((Math.max(0, narr.i) + 0.35) / narr.items.length) * 100;
    }
    fill.style.width = Math.max(0, Math.min(100, pct)).toFixed(1) + '%';
  }

  function narrTimerStart() {
    clearInterval(narr.timer);
    narr.timer = setInterval(function () {
      narrTick();
      updateMiniProgress();
    }, 90);
  }
  function narrTimerStop() { clearInterval(narr.timer); narr.timer = null; }

  /* 오디오 재생 위치(초) → 지금 읽는 절. 누적 상태에 기대지 않고 매번 위치에서 계산한다. */
  function narrTick() {
    if (!narr.playing || narr.mode !== 'audio' || !narr.seg) return;
    var seg = narr.seg;
    var a = narr.els[seg.lang];
    if (!a || a.paused) return;
    var pos = narrPos(a);
    narr.pos = pos;
    if (pos < seg.end - 0.03) return;
    var startI = narr.i, moved = false;
    while (true) {
      var nxt = narr.segs[narr.i + 1];
      if (!nxt || nxt.lang !== seg.lang || nxt.start > pos + 0.03) break;
      narr.i++;
      narr.seg = seg = nxt;
      narr.curV = nxt.v;
      moved = true;
      if (narr.i - startI > 60) break;
    }
    if (moved) {
      /* 같은 파일 안에서 이어 읽는 중 — 표시만 다음 절로 넘긴다 */
      narrHighlight(narr.curV);
      updateNarrUI();
      return;
    }
    narrPlay(narr.i + 1);
  }

  /* 다음에 읽을 언어 파일을 미리 그 위치로 옮겨 두어 전환 순간을 줄인다 */
  function narrPrepare(i) {
    var seg = narr.segs[i];
    if (!seg || !narr.playing) return;
    var a = narrEl(seg.lang);
    if (a.getAttribute('data-src') !== seg.src) {
      a.setAttribute('data-src', seg.src);
      a.src = seg.src;
      try { a.load(); } catch (e) {}
    }
    var t = a.currentTime || 0;
    if (!a.seeking && Math.abs(t - seg.start) > 0.4) {
      try { a.currentTime = seg.start; } catch (e) {}
    }
  }

  function narrPlay(i) {
    if (!narr.playing) return;
    var seg = narr.segs[i];
    if (!seg) { narrFinished(); return; }
    narr.i = i;
    narr.seg = seg;
    narr.curV = seg.v;
    narr.pos = seg.start;
    narrHighlight(seg.v);
    updateNarrUI();
    narrTimerStart();
    var a = narrEl(seg.lang);
    var other = narrEl(seg.lang === 'ko' ? 'en' : 'ko');
    try { other.pause(); } catch (e) {}
    var my = ++narr.token;
    /* audioStart 가 손가락이 닿은 순간에 이미 재생을 시작했으면 그대로 둔다.
       (다시 pause() → play() 하면 아이폰에서 제스처 권한이 끊겨 무음이 된다.) */
    if (narr.kick && narr.kick.el === a) {
      narr.kick = null;
      a.muted = false;
      a.playbackRate = narr.rate;
      posReset(a.currentTime || seg.start);
      narr.pos = a.currentTime || seg.start;
      (function prepareNext() {
        var nxt = narr.segs[i + 1];
        if (nxt && nxt.lang !== seg.lang) narrPrepare(i + 1);
      })();
      return;
    }
    var started = false;
    function doPlay() {
      if (started || my !== narr.token || !narr.playing) return;
      started = true;
      posReset(a.currentTime || seg.start);
      narr.pos = a.currentTime || seg.start;
      a.playbackRate = narr.rate;
      var pr = a.play();
      if (pr && pr.then) {
        pr.then(function () {
          if (my === narr.token && narr.playing && a.muted) a.muted = false;
        }).catch(function (err) {
          if (my !== narr.token) return;
          if (err && err.name === 'NotAllowedError') {
            narrStop(true);
            toast('소리가 막혔어요. ▶ 말씀 듣기를 한 번 더 눌러 주세요.');
            return;
          }
          ttsStart(seg.v);
        });
      } else if (a.muted) a.muted = false;
    }
    /* 파일을 받아 오는 중(seek 중·데이터 부족)이면 재생을 미룬다.
       아이폰은 이 상태에서 play() 를 부르면 소리가 영영 시작하지 않는다. */
    var tries = 0;
    function startIt() {
      if (my !== narr.token || !narr.playing) return;
      if ((a.seeking || a.readyState < 2) && tries++ < 3) {
        var again = function () {
          a.removeEventListener('seeked', again);
          a.removeEventListener('canplay', again);
          clearTimeout(tm);
          startIt();
        };
        var tm = setTimeout(again, 3000);
        a.addEventListener('seeked', again);
        a.addEventListener('canplay', again);
        return;
      }
      doPlay();
    }
    function go() {
      if (my !== narr.token || !narr.playing) return;
      try { a.pause(); } catch (e) {}
      var t = a.currentTime || 0;
      var needSeek = (Math.abs(t - seg.start) > 0.20) || (t > seg.end - 0.08);
      a.playbackRate = narr.rate;
      if (!needSeek) { startIt(); return; }
      /* 아이폰은 재생 중이 아닐 때 currentTime 대입을 미뤄 두는 경우가 있어
         seeked 를 기다린 뒤 재생을 시작한다(오지 않으면 0.7초 뒤 그냥 시작). */
      var doneSeek = false;
      var afterSeek = function () {
        if (doneSeek) return;
        doneSeek = true;
        a.removeEventListener('seeked', afterSeek);
        startIt();
      };
      a.addEventListener('seeked', afterSeek);
      try { a.currentTime = seg.start; } catch (e) { afterSeek(); return; }
      setTimeout(afterSeek, 700);
    }
    /* 다음 절이 다른 언어 파일이면(한영 교차) 미리 그 위치로 옮겨 두어
       전환 순간에 기다리지 않게 한다. */
    (function prepareNext() {
      var nxt = narr.segs[i + 1];
      if (!nxt || nxt.lang === seg.lang) return;
      narrPrepare(i + 1);
    })();
    if (a.getAttribute('data-src') === seg.src && a.readyState >= 1) { go(); return; }
    a.setAttribute('data-src', seg.src);
    a.src = seg.src;
    var once = function () { a.removeEventListener('loadedmetadata', once); go(); };
    a.addEventListener('loadedmetadata', once);
    a.load();
    setTimeout(function () {
      if (my !== narr.token) return;
      a.removeEventListener('loadedmetadata', once);
      if (a.readyState < 1) go();
    }, 4500);
  }

  function audioStart(fromV) {    var segs = narrSegsFor();
    if (!segs) return false;
    narrStop(true);
    var at = 0;
    if (fromV) {
      for (var i = 0; i < segs.length; i++) if (segs[i].v >= fromV) { at = i; break; }
    }
    narr.mode = 'audio';
    narr.segs = segs;
    narr.total = 0;
    segs.forEach(function (s) {
      s.len = Math.max(0.2, s.end - s.start);
      narr.total += s.len;
    });
    /* 두 언어 파일을 미리 받아 두어 절마다 끊김이 없게 한다 */
    ['ko', 'en'].forEach(function (lang) {
      var src = null;
      for (var k = 0; k < segs.length; k++) if (segs[k].lang === lang) { src = segs[k].src; break; }
      if (!src) return;
      var a = narrEl(lang);
      if (a.getAttribute('data-src') !== src) {
        a.setAttribute('data-src', src);
        a.src = src;
        try { a.load(); } catch (e) {}
      }
    });
    /* 아이폰·카톡 인앱 브라우저: 첫 재생은 손가락이 닿은 순간(이 함수가 불린 같은 호출 안)에
       play() 를 불러야 소리가 난다. 예전처럼 무음으로 깨운 뒤 나중에 소리를 켜는 방식은
       iOS 에서 무음인 채로 남는 경우가 있어, 곧바로 소리를 켜고 재생을 시작한다. */
    var first = segs[at] || segs[0];
    if (first) {
      var a0 = narrEl(first.lang);
      a0.muted = false;
      try { a0.currentTime = first.start; } catch (e) {}
      var pr0 = null;
      try { pr0 = a0.play(); } catch (e) {}
      if (pr0 && pr0.then) {
        pr0.catch(function (err) {
          if (!narr.playing) return;
          narrStop(true);
          toast(err && err.name === 'NotAllowedError'
            ? '소리가 막혔어요. ▶ 말씀 듣기를 한 번 더 눌러 주세요.'
            : '낭독 소리를 시작하지 못했어요. 잠시 뒤 다시 눌러 주세요.');
        });
      }
      narr.kick = { el: a0 };
      /* 한영 교차에서 두 번째 언어도 같은 제스처 안에서 깨워 둔다 */
      var o0 = narrEl(first.lang === 'ko' ? 'en' : 'ko');
      var oSeg = null;
      for (var q = 0; q < segs.length; q++) {
        if (segs[q].lang !== first.lang) { oSeg = segs[q]; break; }
      }
      if (oSeg && o0.getAttribute('data-src') === oSeg.src) {
        o0.muted = false;
        try {
          var pb = o0.play();
          if (pb && pb.catch) pb.catch(function () {});
        } catch (e) {}
        try { o0.pause(); } catch (e) {}
      }
    }
    narr.playing = true;
    narr.paused = false;
    narr.pos = 0;
    posReset(null);
    narrPlay(at);
    return true;
  }

  function narrStart(fromV) {
    if (AUDIO_IDX === null) {
      toast('낭독을 준비하고 있어요');
      loadAudioIndex().then(function () { narrStart(fromV); });
      return;
    }
    if (audioStart(fromV || 0)) return;
    ttsStart(fromV || 0);
  }

  function narrPause() {
    if (!narr.playing) return;
    narr.playing = false;
    narr.paused = true;
    narrTimerStop();
    if (narr.mode === 'audio' && narr.seg) {
      var a = narr.els[narr.seg.lang];
      if (a) { try { a.pause(); } catch (e) {} }
    } else {
      narr.token++;
      try { speechSynthesis.cancel(); } catch (e) {}
    }
    updateNarrUI();
  }

  function narrResume() {
    if (!narr.paused) return;
    narr.paused = false;
    narr.playing = true;
    if (narr.mode === 'audio' && narr.seg) {
      var a = narrEl(narr.seg.lang);
      a.playbackRate = narr.rate;
      posReset(a.currentTime || narr.seg.start);
      var pr = a.play();
      if (pr && pr.catch) pr.catch(function () {
        narr.playing = false; narr.paused = false; updateNarrUI();
        toast('소리가 막혔어요. ▶ 말씀 듣기를 한 번 더 눌러 주세요.');
      });
      narrTimerStart();
    } else {
      narr.token++;
      ttsSay(narr.i >= 0 ? narr.i : 0);
    }
    updateNarrUI();
  }

  function narrToggle() {
    if (narr.paused) narrResume();
    else if (narr.playing) narrPause();
    else narrStart(0);
  }

  function narrStop(quiet) {
    narr.token++;
    narr.playing = false;
    narr.paused = false;
    narr.i = -1;
    narr.seg = null;
    narr.pos = 0;
    narr.kick = null;
    narr.items = [];
    posReset(null);
    narrTimerStop();
    Object.keys(narr.els).forEach(function (k) {
      try { narr.els[k].pause(); narr.els[k].muted = false; } catch (e) {}
    });
    try { speechSynthesis.cancel(); } catch (e) {}
    $$('#reader .verse.narr-cur').forEach(function (el) { el.classList.remove('narr-cur'); });
    updateNarrUI();
    if (!quiet) toast('낭독을 멈췄어요');
  }

  function narrFinished() {
    narr.playing = false;
    narr.paused = false;
    narr.i = -1;
    narr.seg = null;
    narr.pos = 0;
    narr.kick = null;
    posReset(null);
    narrTimerStop();
    $$('#reader .verse.narr-cur').forEach(function (el) { el.classList.remove('narr-cur'); });
    updateNarrUI();
    toast('이 장을 다 읽었어요');
  }

  function narrSetRate(r) {
    narr.rate = r;
    LS.set(KEY + 'narrRate', r);
    $$('#narrRate button').forEach(function (b) {
      b.classList.toggle('on', +b.dataset.rate === r);
    });
    Object.keys(narr.els).forEach(function (k) { try { narr.els[k].playbackRate = r; } catch (e) {} });
    if (narr.mode === 'tts' && narr.playing) {
      narr.token++;
      try { speechSynthesis.cancel(); } catch (e) {}
      ttsSay(Math.max(0, narr.i));
    }
  }

  narr.rate = (function () {
    var r = +LS.get(KEY + 'narrRate', 1);
    return (r === 0.8 || r === 1 || r === 1.2) ? r : 1;
  })();

  /* ---------------- 기기 음성(Web Speech) 대체 낭독 ---------------- */
  var narrVoiceCache = {};

  function narrVoicesFor(lang) {
    if (!('speechSynthesis' in window)) return [];
    var vs = [];
    try { vs = speechSynthesis.getVoices() || []; } catch (e) { return []; }
    var tag = lang.slice(0, 2).toLowerCase();
    return vs.filter(function (v) {
      return String(v.lang || '').replace('_', '-').toLowerCase().indexOf(tag) === 0;
    });
  }

  function pickNarrVoice(lang) {
    if (narrVoiceCache[lang]) return narrVoiceCache[lang];
    var list = narrVoicesFor(lang);
    if (!list.length) return null;
    var exact = lang.toLowerCase();
    var same = list.filter(function (v) {
      return String(v.lang || '').replace('_', '-').toLowerCase() === exact;
    });
    var pool = same.length ? same : list;
    var pref = lang.indexOf('ko') === 0
      ? ['sora', 'yuna', 'sunhi', 'google', 'heami', 'korean', 'microsoft']
      : ['samantha', 'ava', 'allison', 'google us english', 'jenny', 'aria', 'natural', 'guy', 'david', 'alex'];
    for (var i = 0; i < pref.length; i++) {
      for (var j = 0; j < pool.length; j++) {
        if (String(pool[j].name || '').toLowerCase().indexOf(pref[i]) >= 0) {
          narrVoiceCache[lang] = pool[j];
          return pool[j];
        }
      }
    }
    narrVoiceCache[lang] = pool[0];
    return pool[0];
  }

  if ('speechSynthesis' in window) {
    if (speechSynthesis.addEventListener) {
      speechSynthesis.addEventListener('voiceschanged', function () { narrVoiceCache = {}; });
    }
  }

  function ttsItems(view, fromV) {
    var p = state.passage;
    if (!p || !p.verses) return [];
    var out = [];
    p.verses.forEach(function (row) {
      var v = row[0];
      var en = String(row[1] || '').trim();
      var ko = String(row[2] || '').trim();
      if (view === 'ko') {
        if (ko) out.push({ v: v, lang: 'ko-KR', text: ko });
      } else if (view === 'en') {
        if (en) out.push({ v: v, lang: 'en-US', text: en });
      } else {
        if (ko) out.push({ v: v, lang: 'ko-KR', text: ko });
        if (en) out.push({ v: v, lang: 'en-US', text: en });
      }
    });
    if (fromV) {
      var at = -1;
      for (var i = 0; i < out.length; i++) { if (out[i].v >= fromV) { at = i; break; } }
      if (at > 0) out = out.slice(at);
    }
    return out;
  }

  function ttsSay(i) {
    if (!narr.playing) return;
    if (i >= narr.items.length) { narrFinished(); return; }
    narr.i = i;
    var it = narr.items[i];
    narr.curV = it.v;
    narr.mode = 'tts';
    narrHighlight(it.v);
    updateNarrUI();
    narrTimerStart();
    var u;
    try { u = new SpeechSynthesisUtterance(it.text); }
    catch (e) { toast('낭독을 시작하지 못했어요'); narrStop(true); return; }
    u.lang = it.lang;
    u.rate = narr.rate;
    u.pitch = 1;
    var v = pickNarrVoice(it.lang);
    if (v) u.voice = v;
    var my = ++narr.token;
    var spoken = false;
    u.onstart = function () { spoken = true; };
    u.onend = function () {
      if (my !== narr.token || !narr.playing) return;
      ttsSay(i + 1);
    };
    u.onerror = function (e) {
      if (my !== narr.token || !narr.playing) return;
      var err = e && e.error;
      if (err === 'interrupted' || err === 'canceled') return;
      if (err === 'not-allowed' || err === 'NotAllowedError') {
        narrStop(true);
        toast('낭독을 시작하려면 ▶ 말씀 듣기를 눌러 주세요');
        return;
      }
      ttsSay(i + 1);
    };
    try { speechSynthesis.speak(u); }
    catch (e) { toast('낭독을 재생하지 못했어요'); narrStop(true); return; }
    /* 기기 음성이 아예 시작하지 않으면 읽는 중처럼 보이게 두지 않는다 */
    setTimeout(function () {
      if (my !== narr.token || !narr.playing || spoken) return;
      narrStop(true);
      toast('낭독 음성을 시작하지 못했어요. 잠시 뒤 다시 눌러 주세요.');
    }, 2500);
  }

  function ttsStart(fromV) {
    if (!('speechSynthesis' in window)) { toast('이 브라우저에서는 낭독을 재생할 수 없어요'); return; }
    var items = ttsItems(state.view, fromV || 0);
    if (!items.length) { toast('읽을 본문이 없어요'); return; }
    narrStop(true);
    narr.mode = 'tts';
    narr.segs = [];
    narr.items = items;
    narr.i = 0;
    narr.playing = true;
    narr.paused = false;
    narr.curV = items[0].v;
    ttsSay(0);
  }

  window.addEventListener('pagehide', function () {
    try { speechSynthesis.cancel(); } catch (e) {}
    Object.keys(narr.els).forEach(function (k) { try { narr.els[k].pause(); } catch (e) {} });
  });

  var speakVoice = null;
  function pickVoice() {
    if (!('speechSynthesis' in window)) return null;
    if (speakVoice) return speakVoice;
    var vs = speechSynthesis.getVoices() || [];
    var pref = ['Samantha', 'Ava', 'Allison', 'Google US English', 'Microsoft Aria', 'Alex', 'Karen'];
    var en = vs.filter(function (v) { return /^en[-_]/i.test(v.lang); });
    for (var i = 0; i < pref.length; i++) {
      for (var j = 0; j < en.length; j++) if (en[j].name.indexOf(pref[i]) >= 0) { speakVoice = en[j]; return speakVoice; }
    }
    if (en.length) { speakVoice = en[0]; return speakVoice; }
    return null;
  }
  if ('speechSynthesis' in window) {
    speechSynthesis.onvoiceschanged = function () { speakVoice = null; pickVoice(); };
  }
  function speak(text, rate) {
    if (!('speechSynthesis' in window)) { toast('이 브라우저에서는 발음을 재생할 수 없어요'); return; }
    if (narr.playing || narr.paused) narrStop(true);
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = rate || 0.95;
      u.pitch = 1;
      var v = pickVoice();
      if (v) u.voice = v;
      speechSynthesis.speak(u);
    } catch (e) { toast('발음을 재생하지 못했어요'); }
  }

  var currentWordKey = null;

  function openWord(key) {
    var u = state.units[key];
    if (!u) return;
    currentWordKey = key;
    lookupSeq++;
    var info = lookup(u.text);
    var sheet = $('#wordSheet');
    $('#wWord').textContent = u.text;
    $('#wPos').textContent = info && info.pos ? info.pos : '사전';
    var note = $('#wNote');
    if (info && info.mean) {
      $('#wMean').textContent = info.mean;
      if (info.note) { note.textContent = info.note; note.hidden = false; }
      else note.hidden = true;
    } else {
      $('#wMean').textContent = '내장 사전에 없어 영영 사전에서 찾아보는 중…';
      note.hidden = true;
      fetchExternalWord(u.text);
    }

    var lem = $('#wLemma');
    var head = info && info.head ? info.head : '';
    if (head && head.toLowerCase() !== u.text.toLowerCase().replace(/[\u2019']s$/, '')) {
      lem.textContent = '원형: ' + head;
      lem.hidden = false;
    } else lem.hidden = true;

    var mapRow = $('#wMapRow');
    mapRow.hidden = !u.placeId;

    buildWordMarks(key);
    openSheet('wordSheet');
  }

  function buildWordMarks(key) {
    var box = $('#wMarks');
    var m = state.marks[key] || {};
    var html = '';
    ['yellow', 'pink', 'blue', 'green'].forEach(function (c) {
      html += '<button class="mbtn' + (m.hl === c ? ' on' : '') + '" data-mode="hl" data-value="' + c + '" aria-label="형광펜 ' + c + '"><i class="sw ' + c + '"></i></button>';
    });
    ['△', '✝', '🕊', '♥', '⏰', '📍', '⚡'].forEach(function (s) {
      html += '<button class="mbtn' + (m.sym === s ? ' on' : '') + '" data-mode="sym" data-value="' + s + '">' + s + '</button>';
    });
    html += '<button class="mbtn' + (!m.hl && !m.sym ? ' on' : '') + '" data-mode="erase" data-value="">🧽</button>';
    box.innerHTML = html;
  }

  /* ============================================================
     필기 — 애플펜슬 · S펜 · 손가락 손글씨
     · 본문 카드 전체 높이에 맞춘 투명 캔버스를 본문 위에 얹는다.
     · 필기 모드일 때만 포인터를 받고, 끄면 pointer-events:none 이 되어
       글씨는 그대로 보이면서 단어 사전·지명 지도 클릭이 다시 동작한다.
     · 장(passage id)과 보기 모드별로 localStorage 에 자동 저장한다.
     ============================================================ */
  var INK_COLOR = { black: '#232e28', blue: '#25529b', red: '#b1362f', yellow: '#f2c53d' };
  var ink = {
    on: false,
    canvas: null, ctx: null, dpr: 1, w: 0, h: 0,
    strokes: [], cur: null, drawing: false,
    tool: 'pen', color: 'black', size: 2.6,
    pointers: {}, pan: null,
    saveTimer: null, ready: false
  };

  function inkClamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function inkKeyFor() {
    return KEY + 'ink.' + (state.passage ? state.passage.id : 'none') + '.' + state.view;
  }

  /* 본문이 다시 그려질 때마다 캔버스를 새로 얹는다 */
  function inkAttach() {
    var cv = $('#inkCanvas', reader);
    if (!cv) {
      cv = document.createElement('canvas');
      cv.id = 'inkCanvas';
      cv.className = 'ink-layer';
      cv.setAttribute('aria-hidden', 'true');
      reader.appendChild(cv);
      inkBindCanvas(cv);
    }
    ink.canvas = cv;
    ink.ctx = cv.getContext('2d');
    ink.ready = true;
    inkMeasure();
    inkLoad();
    inkPaintMode();
  }

  function inkMeasure() {
    var cv = ink.canvas;
    if (!cv) return;
    var w = Math.max(1, Math.round(reader.clientWidth));
    var h = Math.max(1, Math.round(reader.clientHeight));
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    ink.dpr = dpr;
    ink.w = w; ink.h = h;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    if (ink.ctx) ink.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function inkLoad() {
    var d = LS.get(inkKeyFor(), null);
    ink.strokes = [];
    if (d && d.strokes && d.strokes.length) {
      var sw = d.w > 0 ? d.w : ink.w, sh = d.h > 0 ? d.h : ink.h;
      var sx = ink.w / sw, sy = ink.h / sh;
      if (!isFinite(sx) || sx <= 0) sx = 1;
      if (!isFinite(sy) || sy <= 0) sy = 1;
      ink.strokes = d.strokes.map(function (st) {
        return {
          k: st.k || 'pen',
          c: st.c || INK_COLOR.black,
          w: +st.w || 2.6,
          pts: (st.pts || []).map(function (p) {
            return [p[0] * sx, p[1] * sy, p[2] == null ? 0.5 : +p[2]];
          })
        };
      });
    }
    inkRedraw();
    inkUpdateUndo();
  }

  function inkSave() {
    clearTimeout(ink.saveTimer);
    ink.saveTimer = setTimeout(inkSaveNow, 350);
  }

  function inkSaveNow() {
    clearTimeout(ink.saveTimer);
    if (!ink.ready || !state.passage) return;
    var key = inkKeyFor();
    if (!ink.strokes.length) { LS.del(key); return; }
    var payload = { w: ink.w, h: ink.h, strokes: ink.strokes };
    /* 기기 저장 공간을 지키기 위해 너무 길어지면 오래된 획부터 덜어낸다 */
    var s = '';
    try { s = JSON.stringify(payload); } catch (e) { return; }
    while (s.length > 900000 && ink.strokes.length > 1) {
      ink.strokes.shift();
      s = JSON.stringify(payload);
    }
    LS.set(key, payload);
  }

  function inkStyle(st) {
    var ctx = ink.ctx;
    if (!ctx) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (st.k === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.fillStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = st.k === 'hl' ? 0.3 : 1;
      ctx.strokeStyle = st.c;
      ctx.fillStyle = st.c;
    }
  }

  function inkBaseW(st) {
    if (st.k === 'hl') return st.w * 5.2;
    if (st.k === 'eraser') return st.w * 5;
    return st.w;
  }

  function inkPress(st, p) {
    if (st.k !== 'pen') return 1;
    var v = p[2];
    if (v == null) v = 0.5;
    return 0.5 + 0.95 * inkClamp(v, 0, 1);
  }

  function inkSeg(a, c, b, w) {
    var ctx = ink.ctx;
    if (!ctx) return;
    ctx.lineWidth = Math.max(0.6, w);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]);
    ctx.stroke();
  }

  function inkDot(p, w) {
    var ctx = ink.ctx;
    if (!ctx) return;
    ctx.beginPath();
    ctx.arc(p[0], p[1], Math.max(0.5, w / 2), 0, Math.PI * 2);
    ctx.fill();
  }

  function inkDrawStroke(st) {
    var pts = st.pts;
    if (!pts || !pts.length) return;
    inkStyle(st);
    var base = inkBaseW(st);
    if (pts.length === 1) { inkDot(pts[0], base * inkPress(st, pts[0])); return; }
    if (pts.length === 2) {
      inkSeg(pts[0], [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], pts[1], base * inkPress(st, pts[1]));
      return;
    }
    for (var i = 1; i < pts.length - 1; i++) {
      var a = i === 1 ? pts[0] : [(pts[i - 1][0] + pts[i][0]) / 2, (pts[i - 1][1] + pts[i][1]) / 2];
      var b = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
      inkSeg(a, pts[i], b, base * inkPress(st, pts[i]));
    }
    var last = pts[pts.length - 1], prev = pts[pts.length - 2];
    inkSeg([(prev[0] + last[0]) / 2, (prev[1] + last[1]) / 2], last, last, base * inkPress(st, last));
  }

  function inkRedraw() {
    var ctx = ink.ctx;
    if (!ctx) return;
    ctx.setTransform(ink.dpr, 0, 0, ink.dpr, 0, 0);
    ctx.clearRect(0, 0, ink.w, ink.h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    for (var i = 0; i < ink.strokes.length; i++) inkDrawStroke(ink.strokes[i]);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  function inkXY(e) {
    var r = ink.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  function inkBindCanvas(cv) {
    cv.addEventListener('pointerdown', inkDown, { passive: false });
    cv.addEventListener('pointermove', inkMove, { passive: false });
    cv.addEventListener('pointerup', inkUp);
    cv.addEventListener('pointercancel', inkUp);
    cv.addEventListener('pointerleave', inkUp);
    cv.addEventListener('contextmenu', function (e) { if (ink.on) e.preventDefault(); });
  }

  function inkDown(e) {
    if (!ink.on) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    ink.pointers[e.pointerId] = { t: e.pointerType, x: e.clientX, y: e.clientY };
    var ids = Object.keys(ink.pointers);
    if (ids.length >= 2) {
      /* 두 손가락 = 본문 스크롤. 그리던 획은 버린다 */
      if (ink.cur) { ink.strokes.pop(); ink.cur = null; inkRedraw(); }
      ink.drawing = false;
      var ys = ids.map(function (id) { return ink.pointers[id].y; });
      ink.pan = {
        y: ys.reduce(function (a, b) { return a + b; }, 0) / ys.length,
        top: window.pageYOffset || document.documentElement.scrollTop || 0
      };
      return;
    }
    if (e.pointerType === 'touch' && ink.penOnly) return;
    try { ink.canvas.setPointerCapture(e.pointerId); } catch (err) {}
    ink.drawing = true;
    var p = inkXY(e);
    var pr = e.pointerType === 'pen' ? (e.pressure || 0.5) : 0.5;
    ink.cur = { k: ink.tool, c: ink.color, w: ink.size, pts: [[p[0], p[1], pr]] };
    ink.strokes.push(ink.cur);
    inkDrawStroke(ink.cur);
  }

  function inkMove(e) {
    var rec = ink.pointers[e.pointerId];
    if (!rec) return;
    rec.x = e.clientX; rec.y = e.clientY;
    var ids = Object.keys(ink.pointers);
    if (ids.length >= 2) {
      if (!ink.pan) return;
      e.preventDefault();
      var ys = ids.map(function (id) { return ink.pointers[id].y; });
      var avg = ys.reduce(function (a, b) { return a + b; }, 0) / ys.length;
      var dy = ink.pan.y - avg;
      if (Math.abs(dy) > 0.5) window.scrollTo(0, Math.max(0, ink.pan.top + dy));
      return;
    }
    if (!ink.drawing || !ink.cur) return;
    e.preventDefault();
    var pts = ink.cur.pts;
    var list = (e.getCoalescedEvents ? e.getCoalescedEvents() : null);
    if (!list || !list.length) list = [e];
    for (var i = 0; i < list.length; i++) {
      var ev = list[i];
      var p = inkXY(ev);
      var last = pts[pts.length - 1];
      if (Math.abs(p[0] - last[0]) < 0.7 && Math.abs(p[1] - last[1]) < 0.7) continue;
      var pr = ev.pointerType === 'pen' ? (ev.pressure || 0.5) : 0.5;
      pts.push([p[0], p[1], pr]);
      if (pts.length > 3000) break;
      inkLiveSegment();
    }
  }

  function inkLiveSegment() {
    var st = ink.cur;
    if (!st) return;
    var pts = st.pts, n = pts.length;
    if (n < 2) return;
    inkStyle(st);
    var base = inkBaseW(st);
    if (n === 2) {
      inkDot(pts[0], base * inkPress(st, pts[0]));
      inkSeg(pts[0], [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], pts[1], base * inkPress(st, pts[1]));
      return;
    }
    var a = [(pts[n - 3][0] + pts[n - 2][0]) / 2, (pts[n - 3][1] + pts[n - 2][1]) / 2];
    var b = [(pts[n - 2][0] + pts[n - 1][0]) / 2, (pts[n - 2][1] + pts[n - 1][1]) / 2];
    inkSeg(a, pts[n - 2], b, base * inkPress(st, pts[n - 2]));
  }

  function inkUp(e) {
    if (!ink.pointers[e.pointerId]) return;
    delete ink.pointers[e.pointerId];
    if (Object.keys(ink.pointers).length < 2) ink.pan = null;
    if (!ink.drawing) return;
    ink.drawing = false;
    var st = ink.cur;
    ink.cur = null;
    if (!st) return;
    if (!st.pts.length) { ink.strokes.pop(); inkRedraw(); return; }
    inkRedraw();
    inkSave();
    inkUpdateUndo();
  }

  function inkUndo() {
    if (!ink.strokes.length) { toast('되돌릴 필기가 없어요'); return; }
    ink.strokes.pop();
    inkRedraw();
    inkSaveNow();
    inkUpdateUndo();
  }

  function inkClear() {
    if (!ink.strokes.length) { toast('지울 필기가 없어요'); return; }
    if (!window.confirm('이 장에 그린 필기를 모두 지울까요?')) return;
    ink.strokes = [];
    inkRedraw();
    inkSaveNow();
    inkUpdateUndo();
    toast('필기를 모두 지웠어요');
  }

  function inkUpdateUndo() {
    var u = $('#inkUndo');
    if (u) u.classList.toggle('act', ink.strokes.length > 0);
  }

  function inkSyncTools() {
    $$('[data-ink-color]').forEach(function (b) { b.classList.toggle('on', b.dataset.inkColor === ink.color); });
    $$('[data-ink-tool]').forEach(function (b) { b.classList.toggle('on', b.dataset.inkTool === ink.tool); });
    $$('[data-ink-size]').forEach(function (b) { b.classList.toggle('on', +b.dataset.inkSize === ink.size); });
  }

  function inkPaintMode() {
    if (ink.canvas) ink.canvas.classList.toggle('on', ink.on);
    var bar = $('#inkBar');
    if (bar) bar.hidden = !ink.on;
    $$('.tool', $('#toolsScroll')).forEach(function (b) {
      if (b.dataset.kind === 'ink') b.classList.toggle('active', ink.on);
      if (b.dataset.kind === 'dict') b.classList.toggle('active', !ink.on && !state.tool);
    });
    inkSyncTools();
    inkUpdateUndo();
  }

  function inkSetMode(on) {
    ink.on = !!on;
    document.body.classList.toggle('inking', ink.on);
    var hint = $('#toolbarHint');
    var tb = $('#toolbar');
    if (ink.on) {
      if (ink.canvas) { inkMeasure(); inkRedraw(); }
      inkPaintMode();
      if (hint) hint.innerHTML = '✏️ <b>필기</b> · 본문 위에 손으로 밑줄·동그라미를 그려 보세요. 두 손가락으로 밀면 스크롤돼요.';
      if (tb) tb.classList.add('marking');
      if (ink.strokes.length) toast('이 장 필기 ' + ink.strokes.length + '획 · 이어 그리거나 ↩로 되돌릴 수 있어요');
    } else {
      inkSaveNow();
      ink.pointers = {}; ink.pan = null; ink.drawing = false;
      if (ink.cur && !ink.cur.pts.length) ink.strokes.pop();
      ink.cur = null;
      inkPaintMode();
      if (!state.tool) {
        if (hint) hint.innerHTML = '단어를 누르면 뜻과 발음, <b>📍지명</b>을 누르면 3단계 지도가 열려요.';
        if (tb) tb.classList.remove('marking');
      }
    }
  }

  function inkResize() {
    if (!ink.canvas || !ink.ctx) return;
    var ow = ink.w;
    var w = Math.max(1, Math.round(reader.clientWidth));
    var h = Math.max(1, Math.round(reader.clientHeight));
    if (w === ow && h === ink.h) return;
    /* 폭이 크게 바뀔 때(회전 등)만 좌표를 비율로 맞춘다 */
    var sx = ow ? w / ow : 1;
    if (Math.abs(sx - 1) > 0.04 && ink.strokes.length) {
      for (var i = 0; i < ink.strokes.length; i++) {
        var pts = ink.strokes[i].pts;
        for (var j = 0; j < pts.length; j++) pts[j][0] *= sx;
      }
      inkSave();
    }
    inkMeasure();
    inkRedraw();
  }

  function inkWatch() {
    if (window.ResizeObserver && reader) {
      try {
        new ResizeObserver(function () {
          if (!ink.ready || ink.drawing) return;
          inkResize();
        }).observe(reader);
      } catch (e) {}
    }
    window.addEventListener('resize', function () { if (ink.ready && !ink.drawing) inkResize(); });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { if (ink.ready && !ink.drawing) inkResize(); }, 350);
    });
  }

  /* ============================================================
     말씀 카드 (한 절 → 양피지 이미지)
     ============================================================ */
  var CARD_W = 1080, CARD_H = 1350;
  var lastCard = null;

  function cardWrap(g, text, maxW, korean) {
    var lines = [], line = '';
    if (korean) {
      var chars = String(text || '').split('');
      for (var i = 0; i < chars.length; i++) {
        var test = line + chars[i];
        if (g.measureText(test).width > maxW && line) { lines.push(line); line = chars[i]; }
        else line = test;
      }
    } else {
      var words = String(text || '').split(/\s+/);
      for (var j = 0; j < words.length; j++) {
        var t = line ? line + ' ' + words[j] : words[j];
        if (g.measureText(t).width > maxW && line) { lines.push(line); line = words[j]; }
        else line = t;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function fitBlock(g, text, maxW, maxLines, fontTpl, korean, startSize, minSize) {
    var size = startSize, lines = [];
    for (; size >= minSize; size -= 2) {
      g.font = fontTpl.replace('{s}', size);
      lines = cardWrap(g, text, maxW, korean);
      if (lines.length <= maxLines) return { lines: lines, size: size };
    }
    g.font = fontTpl.replace('{s}', minSize);
    lines = cardWrap(g, text, maxW, korean).slice(0, maxLines);
    return { lines: lines, size: minSize };
  }

  function drawVerseCard(n, ko, en, p) {
    var cv = document.createElement('canvas');
    cv.width = CARD_W; cv.height = CARD_H;
    var g = cv.getContext('2d');

    var grd = g.createLinearGradient(0, 0, CARD_W, CARD_H);
    grd.addColorStop(0, '#fdf9ee');
    grd.addColorStop(0.45, '#f9f1dd');
    grd.addColorStop(1, '#f1e4c6');
    g.fillStyle = grd;
    g.fillRect(0, 0, CARD_W, CARD_H);

    var rg = g.createRadialGradient(CARD_W * 0.32, CARD_H * 0.16, 40, CARD_W * 0.32, CARD_H * 0.16, CARD_W * 1.0);
    rg.addColorStop(0, 'rgba(255,255,255,.9)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, CARD_W, CARD_H);

    for (var i = 0; i < 1500; i++) {
      g.fillStyle = 'rgba(120,100,64,' + (0.02 + Math.random() * 0.035) + ')';
      g.fillRect(Math.random() * CARD_W, Math.random() * CARD_H, 1.7, 1.7);
    }

    g.strokeStyle = 'rgba(78,98,66,.5)'; g.lineWidth = 3;
    g.strokeRect(44, 44, CARD_W - 88, CARD_H - 88);
    g.strokeStyle = 'rgba(176,139,87,.55)'; g.lineWidth = 1.2;
    g.strokeRect(58, 58, CARD_W - 116, CARD_H - 116);
    [[58, 58], [CARD_W - 58, 58], [58, CARD_H - 58], [CARD_W - 58, CARD_H - 58]].forEach(function (pt) {
      g.beginPath(); g.arc(pt[0], pt[1], 4, 0, Math.PI * 2);
      g.fillStyle = 'rgba(176,139,87,.85)'; g.fill();
    });

    g.textAlign = 'center';
    g.fillStyle = '#8f6c3d';
    g.font = '600 25px Georgia, "Times New Roman", serif';
    g.fillText('D A I L Y   B R E A D', CARD_W / 2, 168);

    g.strokeStyle = 'rgba(143,108,61,.8)'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(CARD_W / 2, 206); g.lineTo(CARD_W / 2, 262);
    g.moveTo(CARD_W / 2 - 17, 226); g.lineTo(CARD_W / 2 + 17, 226);
    g.stroke();
    g.strokeStyle = 'rgba(176,139,87,.4)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(CARD_W * 0.26, 300); g.lineTo(CARD_W * 0.74, 300); g.stroke();

    var maxW = CARD_W - 240;
    var koFont = '600 {s}px "Nanum Myeongjo", "AppleMyeongjo", Batang, "Palatino Linotype", serif';
    var enFont = 'italic 400 {s}px Georgia, "Iowan Old Style", "Palatino Linotype", serif';
    var koFit = fitBlock(g, ko, maxW, 7, koFont, true, 50, 30);
    var enFit = fitBlock(g, en, maxW, 8, enFont, false, 31, 20);

    var koLH = Math.round(koFit.size * 1.62);
    var enLH = Math.round(enFit.size * 1.6);
    var gap = 62;
    var total = koFit.lines.length * koLH + (enFit.lines.length ? gap + enFit.lines.length * enLH : 0);
    var areaTop = 350, areaBottom = CARD_H - 300;
    var y = areaTop + Math.max(0, (areaBottom - areaTop - total) / 2) + koFit.size;

    g.fillStyle = '#26382d';
    g.font = koFont.replace('{s}', koFit.size);
    koFit.lines.forEach(function (ln) { g.fillText(ln, CARD_W / 2, y); y += koLH; });

    if (enFit.lines.length) {
      y += gap - enLH + Math.round(enFit.size * 0.9);
      g.fillStyle = '#5d5544';
      g.font = enFont.replace('{s}', enFit.size);
      enFit.lines.forEach(function (ln) { g.fillText(ln, CARD_W / 2, y); y += enLH; });
    }

    g.strokeStyle = 'rgba(176,139,87,.45)'; g.lineWidth = 1;
    g.beginPath();
    g.moveTo(CARD_W * 0.34, CARD_H - 258); g.lineTo(CARD_W * 0.66, CARD_H - 258);
    g.stroke();

    g.fillStyle = '#4e6242';
    g.font = '600 33px "Nanum Myeongjo", "AppleMyeongjo", Batang, serif';
    g.fillText((p.refKo || '') + ' ' + n + '절', CARD_W / 2, CARD_H - 202);
    g.fillStyle = '#9b8557';
    g.font = '400 21px Georgia, serif';
    g.fillText(String(p.ref || '').toUpperCase() + ':' + n, CARD_W / 2, CARD_H - 162);
    g.fillStyle = 'rgba(110,100,80,.85)';
    g.font = '400 19px "Apple SD Gothic Neo", sans-serif';
    g.fillText('Daily Bread · 매일의 양식', CARD_W / 2, CARD_H - 116);

    return cv;
  }

  function openVerseCard(v) {
    var p = state.passage;
    if (!p) return;
    var row = null;
    for (var i = 0; i < p.verses.length; i++) if (p.verses[i][0] === v) { row = p.verses[i]; break; }
    if (!row) return;
    var cv = drawVerseCard(v, row[2] || '', row[1] || '', p);
    lastCard = { canvas: cv, url: '', name: 'daily-bread-' + (p.id || 'verse') + '-' + v + '.png' };
    var box = $('#cardPreview');
    box.innerHTML = '';
    cv.className = 'card-canvas';
    box.appendChild(cv);
    $('#cardSub').textContent = (p.refKo || '') + ' ' + v + '절';
    openSheet('cardSheet');
    setTimeout(function () {
      try { if (lastCard && lastCard.canvas === cv) lastCard.url = cv.toDataURL('image/png'); } catch (e) {}
    }, 30);
  }

  function cardUrl() {
    if (!lastCard) return '';
    if (!lastCard.url) {
      try { lastCard.url = lastCard.canvas.toDataURL('image/png'); } catch (e) { return ''; }
    }
    return lastCard.url;
  }

  function saveCard() {
    var url = cardUrl();
    if (!url) { toast('말씀 카드를 만들지 못했어요'); return; }
    var a = document.createElement('a');
    a.href = url;
    a.download = lastCard.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast('말씀 카드를 저장했어요');
  }

  function shareCard() {
    if (!lastCard) return;
    try {
      lastCard.canvas.toBlob(function (blob) {
        if (!blob) { saveCard(); return; }
        var file = new File([blob], lastCard.name, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: 'Daily Bread · 말씀 카드' }).catch(function () {});
        } else saveCard();
      }, 'image/png');
    } catch (e) { saveCard(); }
  }

  /* ============================================================
     지도
     ============================================================ */
  var MAP = { ready: false, map: null, group: null, place: null, level: 1, mode: 'place', tiles: null, fails: 0, fellBack: false };
  var MAJOR_PLACES = {
    jerusalem: 1, bethlehem: 1, nazareth: 1, galilee: 1, capernaum: 1, samaria: 1, judea: 1,
    jericho: 1, 'sea-of-galilee': 1, 'dead-sea': 1, 'red-sea': 1, egypt: 1, 'mount-sinai': 1,
    babylon: 1, nineveh: 1, damascus: 1, antioch: 1, ephesus: 1, corinth: 1, philippi: 1,
    thessalonica: 1, rome: 1, athens: 1, patmos: 1, ur: 1, canaan: 1, israel: 1, judah: 1,
    zion: 1, golgotha: 1, gethsemane: 1, 'mount-of-olives': 1, euphrates: 1, sidon: 1, tyre: 1,
    crete: 1, cyprus: 1, malta: 1, arabia: 1, persia: 1, joppa: 1, caesarea: 1, beersheba: 1,
    shechem: 1, shiloh: 1, hebron: 1, 'mount-carmel': 1, 'mount-hermon': 1, negev: 1, haran: 1
  };
  /* 세계 지도에서는 이름표를 24곳만 달아 겹치지 않게 한다 */
  var WORLD_LABELS = {
    jerusalem: 1, bethlehem: 1, nazareth: 1, galilee: 1, egypt: 1, 'mount-sinai': 1,
    babylon: 1, nineveh: 1, damascus: 1, antioch: 1, ephesus: 1, corinth: 1, rome: 1,
    athens: 1, patmos: 1, philippi: 1, thessalonica: 1, ur: 1, canaan: 1, 'red-sea': 1,
    'dead-sea': 1, euphrates: 1, 'sea-of-galilee': 1, persia: 1
  };

  function addBaseTiles() {
    MAP.tiles = L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&hl=ko&x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'], maxZoom: 20, attribution: '지도 © Google'
    }).addTo(MAP.map);
    MAP.tiles.on('tileerror', function () {
      MAP.fails++;
      if (MAP.fails >= 4 && !MAP.fellBack) {
        MAP.fellBack = true;
        try { MAP.map.removeLayer(MAP.tiles); } catch (e) {}
        MAP.tiles = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
          subdomains: 'abcd', maxZoom: 20, attribution: '© OpenStreetMap © CARTO'
        }).addTo(MAP.map);
        toast('한국어 지도를 불러오지 못해 기본 지도로 표시합니다');
      }
    });
  }

  function initMap() {
    if (MAP.ready) return true;
    if (!window.L) {
      $('#map').innerHTML = '<div class="reader-error"><b>지도를 불러오지 못했어요</b>인터넷 연결을 확인해 주세요.</div>';
      return false;
    }
    MAP.map = L.map('map', {
      zoomControl: true, attributionControl: true, zoomSnap: 0.25,
      minZoom: 2, maxZoom: 14, worldCopyJump: true
    }).setView([31.78, 35.23], 6);
    addBaseTiles();
    MAP.group = L.layerGroup().addTo(MAP.map);
    MAP.ready = true;
    return true;
  }

  function isAreaPlace(p) { return p.kind === 'region' || p.kind === 'country'; }

  function levelZoom(p, level) {
    if (level === 1) return isAreaPlace(p) ? 9 : 12;
    if (level === 2) return (haversine(p, { lat: 31.78, lng: 35.23 }) > 600) ? 5 : 6;
    return 2.5;
  }

  function scaleText(level) {
    return level === 1 ? '🔍 인근 · 도시와 주변 지형 (약 20km)'
      : level === 2 ? '🗺️ 권역 · 이스라엘과 주변국, 지중해 맥락 (약 1,000km)'
      : '🌍 세계 · 유럽·아시아·아프리카 대륙 속 위치';
  }

  function showPlace(id, level, opts) {
    var p = byPlaceId(id);
    if (!p) return;
    opts = opts || {};
    MAP.mode = 'place';
    MAP.place = p;
    MAP.level = level || 1;
    $('#placesIndex').hidden = true;
    $('#mapSheet').classList.remove('index-mode');
    $('#placeInfo').hidden = false;
    $('#mapSteps').style.display = '';
    $('#mapTitle').textContent = p.ko;
    $('#mapSub').textContent = p.en;
    $('#mapScale').textContent = scaleText(MAP.level);
    renderPlaceInfo(p);
    updateStepUI();
    if (initMap()) {
      drawMarkers(p, MAP.level);
      flyTo(p, MAP.level);
      setTimeout(function () { if (MAP.map) MAP.map.invalidateSize(); }, 340);
    }
  }

  function updateStepUI() {
    $$('#mapSteps button').forEach(function (b) {
      b.classList.toggle('on', +b.dataset.level === MAP.level);
    });
  }

  function flyTo(p, level) {
    if (!MAP.map) return;
    MAP.map.flyTo([p.lat, p.lng], levelZoom(p, level), { duration: 0.85 });
  }

  function drawMarkers(p, level) {
    if (!MAP.group) return;
    MAP.group.clearLayers();
    var radius = level === 1 ? 70 : level === 2 ? 450 : 99999;
    var list = PLACES.filter(function (q) {
      return q.id !== p.id && (level === 3 || haversine(p, q) <= radius);
    });
    if (level === 3) list = PLACES.filter(function (q) { return q.id !== p.id; });

    list.forEach(function (q) {
      var m = L.circleMarker([q.lat, q.lng], {
        radius: level === 1 ? 5 : level === 2 ? 4.5 : 3,
        color: '#5f7350', weight: 1, fillColor: '#a9bb93', fillOpacity: 0.9
      });
      var labelled = (level < 3) || (level === 2 && !!MAJOR_PLACES[q.id]) || (level === 3 && !!WORLD_LABELS[q.id]);
      m.bindTooltip(q.ko, labelled
        ? { permanent: true, direction: 'top', offset: [0, -3], className: 'pl-tip perm' }
        : { direction: 'top', offset: [0, -4], className: 'pl-tip' });
      m.on('click', function () { showPlace(q.id, level === 3 ? 2 : level, { fromMarker: true }); });
      m.addTo(MAP.group);
    });

    var icon = L.divIcon({
      className: 'pinicon',
      html: '<div class="mpin"><span>📍</span></div>',
      iconSize: [30, 30], iconAnchor: [15, 28]
    });
    L.marker([p.lat, p.lng], { icon: icon, zIndexOffset: 1000 })
      .addTo(MAP.group)
      .bindTooltip(p.ko, { permanent: true, direction: 'top', offset: [0, -24], className: 'pl-tip perm sel' });
  }

  function renderPlaceInfo(p) {
    var verses = (state.placeVerses[p.id] || []).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(function (a, b) { return a - b; });
    var vchips = verses.map(function (v) {
      return '<button class="vchip" data-goverse="' + v + '">' + v + '절</button>';
    }).join('');
    var near = PLACES.filter(function (q) { return q.id !== p.id; })
      .map(function (q) { return { q: q, d: haversine(p, q) }; })
      .sort(function (a, b) { return a.d - b.d; })
      .slice(0, 4);
    var nhtml = near.map(function (o) {
      return '<button class="nb" data-goplace="' + o.q.id + '"><b>' + esc(o.q.ko) + '</b> ' + Math.round(o.d) + 'km</button>';
    }).join('');

    $('#placeInfo').innerHTML =
      '<div class="pi-head"><h4>' + esc(p.ko) + '</h4><span>' + esc(p.en) + '</span></div>' +
      '<div class="pi-kind">' + (KIND_KO[p.kind] || p.kind) + '</div>' +
      '<p class="pi-desc">' + esc(p.desc) + '</p>' +
      '<p class="pi-ref">📖 ' + esc(p.ref) + '</p>' +
      '<div class="pi-coord">' + p.lat.toFixed(4) + '° N, ' + p.lng.toFixed(4) + '° E</div>' +
      (vchips ? '<div class="nearby-title">이 본문에서</div><div class="pi-verses">' + vchips + '</div>' : '') +
      '<div class="nearby-title">가까운 지명</div><div class="nearby">' + nhtml + '</div>';
  }

  function openPlacesIndex() {
    openSheet('mapSheet');
    MAP.mode = 'index';
    MAP.place = null;
    $('#mapSteps').style.display = 'none';
    $('#placeInfo').hidden = true;
    $('#placesIndex').hidden = false;
    $('#mapSheet').classList.add('index-mode');
    $('#mapTitle').textContent = '성경 지명 ' + PLACES.length + '곳';
    $('#mapSub').textContent = '지명을 골라 인근 → 권역 → 세계로 살펴보세요';
    $('#mapScale').textContent = '🗺️ 지중해와 고대 근동의 지명을 한눈에';
    renderPlaceList('');
    if (initMap()) {
      MAP.group.clearLayers();
      PLACES.forEach(function (q) {
        var m = L.circleMarker([q.lat, q.lng], {
          radius: 3.4, color: '#5f7350', weight: 1, fillColor: '#a9bb93', fillOpacity: 0.85
        });
        m.bindTooltip(q.ko, { direction: 'top' });
        m.on('click', function () { showPlace(q.id, 1); });
        m.addTo(MAP.group);
      });
      MAP.map.setView([31.6, 35.4], 4);
      setTimeout(function () { MAP.map.invalidateSize(); }, 120);
    }
  }

  function renderPlaceList(q) {
    var needle = q.trim().toLowerCase();
    var list = PLACES.filter(function (p) {
      if (!needle) return true;
      return p.ko.indexOf(q.trim()) >= 0 || p.en.toLowerCase().indexOf(needle) >= 0 ||
        p.aliases.some(function (a) { return a.indexOf(needle) >= 0; });
    });
    if (!list.length) { $('#placeList').innerHTML = '<p class="empty">찾는 지명이 없어요.</p>'; return; }
    $('#placeList').innerHTML = list.map(function (p) {
      return '<button class="place-row" data-place="' + p.id + '"><i class="pdot"></i>' +
        '<span class="pname">' + esc(p.ko) + '</span><span class="pen">' + esc(p.en) + '</span>' +
        '<span class="pkind">' + (KIND_KO[p.kind] || p.kind) + '</span></button>';
    }).join('');
  }

  /* ============================================================
     보기 전환 · 절 이동
     ============================================================ */
  function setView(v, silent) {
    if (['both', 'en', 'ko'].indexOf(v) < 0) v = 'both';
    var narrWasActive = !!(narr.playing || narr.paused);
    var narrAt = narr.curV;
    /* 필기는 보기 모드별로 따로 저장된다 — 모드를 바꾸기 전에 지금 것을 먼저 저장한다 */
    if (ink.ready) inkSaveNow();
    state.view = v;
    reader.classList.remove('view-both', 'view-en', 'view-ko');
    reader.classList.add('view-' + v);
    $$('#viewSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.view === v); });
    if (!silent) LS.set(KEY + 'view', v);
    if (ink.ready) {
      requestAnimationFrame(function () {
        if (!ink.canvas) return;
        inkMeasure();
        inkLoad();
      });
    }
    /* 낭독 중에 보기 모드를 바꾸면 바뀐 모드로 지금 절부터 다시 읽는다 */
    if (narrWasActive && !silent && state.passage) narrStart(narrAt || 0);
  }

  function goVerse(v) {
    closeSheet();
    var el = reader.querySelector('.verse[data-v="' + v + '"]');
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('flash');
    setTimeout(function () { el.classList.remove('flash'); }, 1900);
  }

  /* ============================================================
     묵상 노트
     ============================================================ */
  var NOTE_FIELDS = ['obs', 'int', 'app', 'prayer'];
  var draftTimer = null;
  var obsMeta = { auto: '', locked: false };

  function draftKey() { return KEY + 'draft.' + (state.passage ? state.passage.id : 'none'); }
  function obsMetaKey() { return KEY + 'obsmeta.' + (state.passage ? state.passage.id : 'none'); }

  function loadObsMeta() {
    var m = LS.get(obsMetaKey(), null);
    obsMeta = { auto: (m && m.auto) || '', locked: !!(m && m.locked) };
  }
  function saveObsMeta() { LS.set(obsMetaKey(), obsMeta); }

  function updateObsStatus() {
    var el = $('#obsStatus');
    var hint = $('#dockHint');
    if (el) {
      if (obsMeta.locked) {
        el.hidden = false;
        el.className = 'obs-status locked';
        el.textContent = '직접 고친 관찰이에요. ✨ 버튼을 누르면 최신 하이라이트 정리를 다시 넣어요.';
      } else if (obsMeta.auto) {
        el.hidden = false;
        el.className = 'obs-status';
        el.textContent = '분석 칩과 내 마킹을 자동으로 정리해 두었어요. 칩을 바꾸면 바로 다시 정리돼요.';
      } else {
        el.hidden = true;
        el.textContent = '';
      }
    }
    if (hint) {
      var show = !obsMeta.locked && !!obsMeta.auto;
      hint.textContent = show ? '관찰 자동 정리됨' : '';
      hint.classList.toggle('show', show);
    }
  }

  function saveDraftNow() {
    if (!state.passage) return;
    clearTimeout(draftTimer);
    LS.set(draftKey(), currentDraft());
    setSaveState('저장됨 · ' + timeStr());
  }

  /* 켜진 분석 칩 + 내 마킹 → ① 관찰 요약 텍스트 */
  function refreshObservationAuto() {
    if (!state.passage || obsMeta.locked) return;
    var sum = buildObservationSummary();
    obsMeta.auto = sum;
    saveObsMeta();
    var el = $('#obs');
    if (el) el.value = sum;
    saveDraftNow();
    updateObsStatus();
  }

  function insertObservationSummary() {
    if (!state.passage) return;
    var sum = buildObservationSummary();
    if (!sum) { toast('먼저 분석 칩을 켜거나 본문에 마킹해 보세요'); return; }
    var el = $('#obs');
    var base = el.value;
    if (obsMeta.auto && base.indexOf(obsMeta.auto) >= 0) base = base.replace(obsMeta.auto, '');
    base = base.replace(/\n{3,}/g, '\n\n').trim();
    if (!obsMeta.locked || !base) {
      el.value = sum;
      obsMeta.locked = false;
    } else {
      el.value = base + '\n\n' + sum;
      obsMeta.locked = true;
    }
    obsMeta.auto = sum;
    saveObsMeta();
    saveDraftNow();
    updateObsStatus();
    toast(obsMeta.locked ? '관찰 칸에 하이라이트 정리를 더했어요' : '관찰 칸을 하이라이트로 정리했어요');
  }

  function onObsInput() {
    if (!state.passage) return;
    var el = $('#obs');
    if (!el) return;
    if (!obsMeta.locked && el.value !== obsMeta.auto) {
      obsMeta.locked = true;
      saveObsMeta();
      updateObsStatus();
    }
  }

  function currentDraft() {
    var d = {};
    NOTE_FIELDS.forEach(function (f) { var el = $('#' + f); d[f] = el ? el.value.trim() : ''; });
    return d;
  }

  function setSaveState(txt) { $('#saveState').textContent = txt; }

  function loadDraft() {
    var d = LS.get(draftKey(), {});
    NOTE_FIELDS.forEach(function (f) { $('#' + f).value = d[f] || ''; });
    setSaveState('자동 저장');
    updateObsStatus();
  }

  function flushDraft() {
    if (!state.passage) return;
    clearTimeout(draftTimer);
    var d = currentDraft();
    if (d.obs || d.int || d.app || d.prayer) {
      LS.set(draftKey(), d);
      setSaveState('저장됨 · ' + timeStr());
    }
  }

  function scheduleDraft() {
    clearTimeout(draftTimer);
    setSaveState('저장 중…');
    draftTimer = setTimeout(function () {
      LS.set(draftKey(), currentDraft());
      setSaveState('저장됨 · ' + timeStr());
    }, 550);
  }

  function saveNote() {
    if (!state.passage) return;
    var d = currentDraft();
    if (!d.obs && !d.int && !d.app && !d.prayer) { toast('노트를 먼저 적어 주세요'); return; }
    var list = LS.get(KEY + 'notes', []);
    var date = todayStr();
    var idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].date === date && list[i].passageId === state.passage.id) { idx = i; break; }
    var rec = {
      id: idx >= 0 ? list[idx].id : 'n' + Date.now(),
      date: date,
      passageId: state.passage.id,
      ref: state.passage.ref,
      refKo: state.passage.refKo,
      custom: !!state.passage.custom,
      verses: state.passage.custom ? state.passage.verses : null,
      obs: d.obs, int: d.int, app: d.app, prayer: d.prayer,
      ts: Date.now()
    };
    if (idx >= 0) list[idx] = rec; else list.unshift(rec);
    LS.set(KEY + 'notes', list);
    LS.set(draftKey(), d);
    updateNoteCount();
    updateStudySaved();
    toast(todayShortKo() + ' 묵상이 저장되었습니다');
  }

  function updateNoteCount() {
    var list = LS.get(KEY + 'notes', []);
    $('#noteCount').textContent = list.length;
  }

  function renderNotesList() {
    var list = LS.get(KEY + 'notes', []);
    var body = $('#notesListBody');
    if (!body) return;
    updateNoteCount();
    if (!list.length) {
      body.innerHTML = '<p class="empty">아직 저장된 기록이 없어요.<br>오늘의 묵상 노트를 남겨 보세요.</p>';
      return;
    }
    body.innerHTML = list.map(function (n) {
      var pre = [n.obs, n.int, n.app, n.prayer].filter(Boolean).join(' ');
      return '<div class="note-card">' +
        '<div class="nc-head"><span class="nc-ref">' + esc(n.refKo) + '</span><span class="nc-date">' + dateKo(n.date) + '</span></div>' +
        '<p class="nc-pre">' + esc(pre.slice(0, 90) || '(빈 기록)') + '</p>' +
        '<div class="nc-actions"><button class="btn small" data-note="' + n.id + '">펼쳐 보기</button>' +
        '<button class="btn small primary" data-openpass="' + n.id + '">이 본문 열기</button></div>' +
        '</div>';
    }).join('');
  }

  function showNoteDetail(id) {
    var list = LS.get(KEY + 'notes', []);
    var n = list.filter(function (x) { return x.id === id; })[0];
    if (!n) return;
    var secs = [['관찰', n.obs], ['해석', n.int], ['적용', n.app], ['오늘의 기도', n.prayer]]
      .filter(function (s) { return s[1]; })
      .map(function (s) { return '<div class="nd-sec"><b>' + s[0] + '</b><p>' + esc(s[1]) + '</p></div>'; }).join('');
    $('#notesListBody').innerHTML =
      '<button class="btn small" id="ndBack">‹ 목록</button>' +
      '<div class="note-detail" style="margin-top:10px">' +
      '<h4>' + esc(n.refKo) + '</h4><div class="nd-date">' + dateKo(n.date) + ' · ' + esc(n.ref) + '</div>' + secs + '</div>' +
      '<div class="notes-actions"><button class="btn primary" data-openpass="' + n.id + '">이 본문 열기</button>' +
      '<button class="btn" data-delnote="' + n.id + '">삭제</button></div>';
    var back = $('#ndBack');
    if (back) back.addEventListener('click', renderNotesList);
  }

  /* ============================================================
     묵상 노트 고정 도크 (분할 화면)
     ============================================================ */
  function setDock(open, silent) {
    var d = $('#notesDock');
    if (!d) return;
    d.classList.toggle('open', !!open);
    document.body.classList.toggle('dock-open', !!open);
    document.body.classList.toggle('dock-tall', !!open && d.classList.contains('tall'));
    var h = $('#dockHandle');
    if (h) {
      h.setAttribute('aria-expanded', open ? 'true' : 'false');
      var lb = $('.dh-label', h);
      if (lb) lb.textContent = open ? '묵상 노트' : '묵상 노트 열기';
    }
    var ob = $('#btnOpenDock');
    if (ob) ob.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!silent) LS.set(KEY + 'dockOpen', !!open);
    if (open) {
      switchDockTab(LS.get(KEY + 'dockTab', 'obs'));
      updateObsStatus();
    }
  }

  function switchDockTab(name) {
    if (!name) name = 'obs';
    var tabs = $('#dockTabs');
    if (!tabs) return;
    $$('button[data-pane]', tabs).forEach(function (b) {
      var on = b.dataset.pane === name;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var hit = false;
    $$('#dockPanes .dpane').forEach(function (p) {
      var on = p.dataset.pane === name;
      p.classList.toggle('on', on);
      if (on) hit = true;
    });
    if (!hit) {
      var first = $('#dockPanes .dpane');
      if (first) first.classList.add('on');
    }
    LS.set(KEY + 'dockTab', name);
    if (name === 'list') renderNotesList();
  }

  function setDockTall(on) {
    var d = $('#notesDock');
    if (!d) return;
    d.classList.toggle('tall', !!on);
    document.body.classList.toggle('dock-tall', !!(on && d.classList.contains('open')));
    var b = $('#dockSize');
    if (b) {
      b.textContent = on ? '보통 크기' : '전체 크게';
      b.setAttribute('title', on ? '노트를 보통 크기로 줄입니다' : '노트를 화면 가득 크게 엽니다');
    }
  }

  function bindDock() {
    var h = $('#dockHandle');
    if (h) h.addEventListener('click', function () {
      var d = $('#notesDock');
      setDock(!(d && d.classList.contains('open')));
    });
    var fold = $('#dockFold');
    if (fold) fold.addEventListener('click', function () { setDock(false); });
    var size = $('#dockSize');
    if (size) size.addEventListener('click', function () {
      var d = $('#notesDock');
      setDockTall(!(d && d.classList.contains('tall')));
    });
    var open = $('#btnOpenDock');
    if (open) open.addEventListener('click', function () {
      setDock(true);
      switchDockTab('obs');
      var obs = $('#obs');
      if (obs) setTimeout(function () { obs.focus(); }, 260);
    });
    var tabs = $('#dockTabs');
    if (tabs) tabs.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-pane]');
      if (b) switchDockTab(b.dataset.pane);
    });
    var fill = $('#btnObsFill');
    if (fill) fill.addEventListener('click', insertObservationSummary);
    var obs = $('#obs');
    if (obs) obs.addEventListener('input', onObsInput);
  }

  /* ============================================================
     본문 붙여넣기
     ============================================================ */
  function parseVerses(raw) {
    if (!raw) return [];
    var text = String(raw).replace(/\r/g, '').replace(/\u00a0/g, ' ').trim();
    if (!text) return [];
    text = text.replace(/\[[A-Za-z0-9]{1,3}\]/g, '').replace(/\{[A-Za-z0-9]{1,3}\}/g, '').replace(/[\u2020\u2021]/g, '');
    var re = /(?:^|[\n]|\s)(\d{1,3})[\.\)]?\s+/g, m, cands = [];
    while ((m = re.exec(text))) {
      cands.push({ n: parseInt(m[1], 10), start: m.index + m[0].indexOf(m[1]), end: m.index + m[0].length });
    }
    // 가장 긴 연속 절 번호 묶음을 찾는다 (1절부터 시작하지 않아도 됨)
    var best = [];
    for (var i = 0; i < cands.length; i++) {
      var run = [cands[i]];
      for (var j = i + 1; j < cands.length; j++) {
        if (cands[j].n === run[run.length - 1].n + 1) run.push(cands[j]);
        else if (cands[j].n > run[run.length - 1].n + 1) break;
      }
      if (run.length > best.length) best = run;
    }
    if (best.length >= 2) {
      var out = [];
      for (var k = 0; k < best.length; k++) {
        var s0 = best[k].end;
        var e0 = k + 1 < best.length ? best[k + 1].start : text.length;
        var body = text.slice(s0, e0).replace(/\s+/g, ' ').trim();
        if (body) out.push({ n: best[k].n, text: body });
      }
      if (out.length) return out;
    }
    // 한 절만 있는 경우: 맨 앞 번호를 그 절 번호로 사용
    if (cands.length === 1 && /^\s*\d{1,3}[\.\)]?\s+/.test(text)) {
      return [{ n: cands[0].n, text: text.slice(cands[0].end).replace(/\s+/g, ' ').trim() }];
    }
    var paras = text.split(/\n\s*\n/).map(function (p) { return p.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    if (paras.length > 1) return paras.map(function (p, i2) { return { n: i2 + 1, text: p }; });
    return [{ n: 1, text: text.replace(/\s+/g, ' ') }];
  }

  function combinePaste() {
    var en = parseVerses($('#pasteEn').value);
    var ko = parseVerses($('#pasteKo').value);
    var enMap = {}, koMap = {};
    en.forEach(function (v) { enMap[v.n] = v.text; });
    ko.forEach(function (v) { koMap[v.n] = v.text; });
    var nums = {};
    Object.keys(enMap).forEach(function (n) { nums[n] = 1; });
    Object.keys(koMap).forEach(function (n) { nums[n] = 1; });
    var list = Object.keys(nums).map(Number).sort(function (a, b) { return a - b; });
    return { verses: list.map(function (n) { return [n, enMap[n] || '', koMap[n] || '']; }), enCount: en.length, koCount: ko.length };
  }

  function updatePasteInfo() {
    var c = combinePaste();
    var info = $('#pasteInfo');
    if (!c.enCount && !c.koCount) { info.textContent = ''; info.className = 'paste-info'; return; }
    var txt = '영어 ' + c.enCount + '절 · 한글 ' + c.koCount + '절 → ' + c.verses.length + '절로 짝지었습니다.';
    if (c.enCount > 1 && c.koCount > 1 && c.enCount !== c.koCount) {
      txt += ' 절 번호가 다른 부분은 있는 쪽만 표시됩니다.';
      info.className = 'paste-info warn';
    } else info.className = 'paste-info';
    info.textContent = txt;
  }

  function loadPasted() {
    var c = combinePaste();
    if (!c.verses.length) { toast('붙여넣은 본문이 없어요'); return; }
    var title = $('#pasteTitleInput').value.trim();
    var p = {
      id: 'custom-' + Date.now(),
      bookNr: 0, chapter: 0,
      ref: '붙여넣은 본문 · ' + c.verses.length + '절',
      refKo: title || '내 본문',
      translation: 'CUSTOM', source: 'custom', custom: true,
      koMissing: !c.koCount,
      verses: c.verses
    };
    var recent = LS.get(KEY + 'custom', []);
    recent.unshift({ id: p.id, title: title || '내 본문', ts: Date.now(), verses: c.verses, hasKo: !!c.koCount });
    recent = recent.slice(0, 6);
    LS.set(KEY + 'custom', recent);
    renderRecentCustom();
    closeSheet();
    openPassage(p, null);
    LS.set(KEY + 'last', { customId: p.id, ts: Date.now() });
    toast('내 본문으로 공부를 시작합니다');
  }

  function renderRecentCustom() {
    var list = LS.get(KEY + 'custom', []);
    var box = $('#recentCustom');
    if (!list.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<p class="recent-title">최근 붙여넣은 본문</p>' + list.map(function (c) {
      return '<div class="recent-row"><button class="load" data-loadcustom="' + c.id + '">' + esc(c.title) +
        ' <span class="tiny">· ' + c.verses.length + '절' + (c.hasKo ? ' · 한영' : '') + '</span></button>' +
        '<button class="del" data-delcustom="' + c.id + '">삭제</button></div>';
    }).join('');
  }

  /* ============================================================
     본문 선택
     ============================================================ */
  function buildQuickChips() {
    $('#quickChips').innerHTML = QUICK.map(function (q) {
      return '<button class="chip" data-nr="' + q.nr + '" data-ch="' + q.ch + '">' + q.label + '</button>';
    }).join('');
  }

  function buildBookGrid(tab) {
    var list = tab === 'ot' ? BOOKS.slice(0, 39) : BOOKS.slice(39);
    $('#bookGrid').innerHTML = list.map(function (b) {
      return '<button class="book" data-nr="' + b.nr + '">' + b.ko + '<small>' + b.en + ' · ' + b.chapters + '</small></button>';
    }).join('');
    $$('#bookTabs button').forEach(function (x) { x.classList.toggle('on', x.dataset.tab === tab); });
    $('#chapterPanel').hidden = true;
    $('#bookGrid').hidden = false;
  }

  function showChapters(book) {
    chapterPanelBook = book;
    $('#bookGrid').hidden = true;
    $('#chapterPanel').hidden = false;
    $('#chapterBookName').textContent = book.ko + ' · ' + book.en;
    var html = '';
    for (var i = 1; i <= book.chapters; i++) {
      var cur = state.passage && state.passage.bookNr === book.nr && state.passage.chapter === i;
      html += '<button class="chap' + (cur ? ' cur' : '') + '" data-nr="' + book.nr + '" data-ch="' + i + '">' + i + '</button>';
    }
    $('#chapterGrid').innerHTML = html;
  }

  function findBook(name) {
    var n = name.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!n) return null;
    var i;
    for (i = 0; i < BOOKS.length; i++) {
      var b = BOOKS[i];
      if (b.ko === name.trim() || b.en.toLowerCase() === n || b.koAbbr === name.trim() || b.enAbbr.toLowerCase() === n) return b;
    }
    var cands = BOOKS.filter(function (b) {
      return b.ko.indexOf(name.trim()) === 0 || b.en.toLowerCase().indexOf(n) === 0 || b.koAbbr === name.trim();
    }).sort(function (a, b) { return a.nr - b.nr; });
    return cands[0] || null;
  }

  function parseRef(q) {
    var s = String(q || '').replace(/\s+/g, ' ').trim();
    if (!s) return null;
    var m = s.match(/^(.*?)\s*(\d{1,3})\s*(?:장|편)?(?:\s*[:：]\s*(\d{1,3}))?\s*$/);
    if (!m) return null;
    var book = findBook(m[1].trim());
    if (!book) return null;
    var ch = parseInt(m[2], 10);
    var v = m[3] ? parseInt(m[3], 10) : null;
    if (!(ch >= 1 && ch <= book.chapters)) return null;
    return { bookNum: book.nr, chapter: ch, verse: v };
  }

  function openPicker() {
    buildBookGrid('ot');
    openSheet('pickerSheet');
  }

  /* ============================================================
     시트
     ============================================================ */
  function syncSheetA11y() {
    $$('.sheet').forEach(function (s) {
      var open = s.classList.contains('open');
      s.setAttribute('aria-hidden', open ? 'false' : 'true');
      if (open) s.removeAttribute('inert'); else s.setAttribute('inert', '');
    });
  }

  function openSheet(id) {
    closeSheet();
    var el = $('#' + id);
    if (!el) return;
    el.classList.add('open');
    syncSheetA11y();
    $('.sheet-backdrop').classList.add('show');
    document.body.style.overflow = 'hidden';
    if (id === 'mapSheet' && MAP.map) {
      setTimeout(function () { MAP.map.invalidateSize(); }, 330);
    }
  }
  function closeSheet() {
    $$('.sheet.open').forEach(function (s) { s.classList.remove('open'); });
    syncSheetA11y();
    $('.sheet-backdrop').classList.remove('show');
    document.body.style.overflow = '';
  }

  /* ============================================================
     이벤트
     ============================================================ */
  function bindEvents() {
    /* 상단 */
    $('#btnPicker').addEventListener('click', openPicker);
    $('#btnHelp').addEventListener('click', function () { openSheet('helpSheet'); });
    $('#btnPlaces').addEventListener('click', openPlacesIndex);
    $('#hintClose').addEventListener('click', function () {
      $('#hintbar').classList.remove('show');
      LS.set(KEY + 'hintDismissed', true);
    });

    /* 보기 전환 */
    $('#viewSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-view]');
      if (b) setView(b.dataset.view);
    });

    /* 말씀 듣기 */
    var nPlay = $('#btnNarrPlay');
    if (nPlay) nPlay.addEventListener('click', function () {
      if (narr.paused) narrResume();
      else if (narr.playing) narrStart(narr.curV);
      else narrStart(0);
    });
    var mpT = $('#mpToggle');
    if (mpT) mpT.addEventListener('click', function () {
      if (narr.playing) narrPause();
      else if (narr.paused) narrResume();
      else narrStart(narr.curV || 0);
    });
    var mpS = $('#mpStop');
    if (mpS) mpS.addEventListener('click', function () { narrStop(false); });
    var nPause = $('#btnNarrPause');
    if (nPause) nPause.addEventListener('click', narrPause);
    var nStop = $('#btnNarrStop');
    if (nStop) nStop.addEventListener('click', function () { narrStop(false); });
    var nRate = $('#narrRate');
    if (nRate) {
      $$('button[data-rate]', nRate).forEach(function (b) {
        b.classList.toggle('on', +b.dataset.rate === narr.rate);
        b.addEventListener('click', function () { narrSetRate(+b.dataset.rate); });
      });
    }

    /* 도구 */
    $('#toolsScroll').addEventListener('click', function (e) {
      var b = e.target.closest('.tool');
      if (!b || b.classList.contains('sep')) return;
      if (b.dataset.kind === 'dict') { setTool(null); return; }
      if (b.dataset.kind === 'ink') {
        if (!ink.on) {
          state.tool = null;
          $$('.tool', $('#toolsScroll')).forEach(function (x) { x.classList.remove('active'); });
        }
        inkSetMode(!ink.on);
        return;
      }
      if (b.dataset.kind === 'hl') setTool({ k: 'hl', color: b.dataset.color, label: { yellow: '노랑', pink: '분홍', blue: '하늘', green: '연두' }[b.dataset.color] });
      else if (b.dataset.kind === 'sym') setTool({ k: 'sym', sym: b.dataset.sym, label: { '△': '하나님', '✝': '예수님', '🕊': '성령님', '♥': '사랑', '⏰': '때', '📍': '장소', '⚡': '대조' }[b.dataset.sym] });
      else setTool({ k: 'erase' });
    });

    /* 필기 도구 줄 */
    var inkBar = $('#inkBar');
    if (inkBar) {
      inkBar.addEventListener('click', function (e) {
        var c = e.target.closest('[data-ink-color]');
        if (c) {
          ink.color = c.dataset.inkColor;
          if (ink.tool === 'eraser') ink.tool = 'pen';
          inkSyncTools();
          return;
        }
        var t = e.target.closest('[data-ink-tool]');
        if (t) { ink.tool = t.dataset.inkTool; inkSyncTools(); return; }
        var s = e.target.closest('[data-ink-size]');
        if (s) { ink.size = +s.dataset.inkSize; inkSyncTools(); return; }
        if (e.target.closest('#inkUndo')) { inkUndo(); return; }
        if (e.target.closest('#inkClear')) { inkClear(); return; }
      });
    }

    /* 본문 탭 */
    reader.addEventListener('click', function (e) {
      var nav = e.target.closest('[data-chnav]');
      if (nav && !nav.disabled && state.passage && state.passage.bookNr) {
        loadChapter(state.passage.bookNr, state.passage.chapter + (+nav.dataset.chnav), null);
        return;
      }
      var cardBtn = e.target.closest('.vcard');
      if (cardBtn) { openVerseCard(+cardBtn.dataset.v); return; }
      var pl = e.target.closest('.pl');
      var wd = e.target.closest('.wd');
      var vn = e.target.closest('.vnum');
      if (state.tool) {
        if (pl) { applyCurrentTool(unitKeyFromEl(pl)); return; }
        if (wd) { applyCurrentTool(unitKeyFromEl(wd)); return; }
        if (vn) { applyCurrentTool('v:' + vn.dataset.v); return; }
        return;
      }
      if (pl) { var u = state.units[unitKeyFromEl(pl)]; if (u && u.placeId) { openSheet('mapSheet'); showPlace(u.placeId, 1); } return; }
      if (wd) { openWord(unitKeyFromEl(wd)); return; }
      if (vn) {
        if (narr.playing || narr.paused) { narrStart(+vn.dataset.v); return; }
        toast('위의 표시 도구를 고른 뒤 절 번호를 누르면 구절 전체가 마킹돼요');
      }
    });

    /* 프리셋 패널 */
    var pb = $('#presetBody');
    if (pb) pb.addEventListener('click', function (e) {
      var chip = e.target.closest('.pchip');
      if (chip) { togglePreset(chip.dataset.cat, chip.dataset.id); return; }
      if (e.target.closest('#presetAll')) { setAllPresets(true); return; }
      if (e.target.closest('#presetClear')) { setAllPresets(false); return; }
    });
    var pt = $('#presetToggle');
    if (pt) {
      var presetLabel = function (closed) {
        pt.setAttribute('aria-expanded', closed ? 'false' : 'true');
      };
      var presetOpen = LS.get(KEY + 'presetOpen', false) === true;
      $('#presetPanel').classList.toggle('closed', !presetOpen);
      presetLabel(!presetOpen);
      pt.addEventListener('click', function () {
        var panel = $('#presetPanel');
        var closed = panel.classList.toggle('closed');
        presetLabel(closed);
        LS.set(KEY + 'presetOpen', !closed);
      });
    }
    document.addEventListener('click', function (e) {
      var ipf = e.target.closest('#ipFold');
      if (ipf) {
        var ip = $('#intPrompt');
        if (!ip) return;
        var fold = ip.classList.toggle('folded');
        ipf.textContent = fold ? '펼치기' : '접기';
        ipf.setAttribute('aria-expanded', fold ? 'false' : 'true');
        LS.set(KEY + 'ipFold', fold);
        return;
      }
      var f = e.target.closest('#gbFold');
      if (!f) return;
      var body = $('#gbBody');
      if (!body) return;
      var hide = !body.hidden;
      body.hidden = hide;
      f.textContent = hide ? '펼치기' : '접기';
      f.setAttribute('aria-expanded', hide ? 'false' : 'true');
    });

    /* 말씀 카드 */
    if ($('#btnCardSave')) $('#btnCardSave').addEventListener('click', saveCard);
    if ($('#btnCardShare')) $('#btnCardShare').addEventListener('click', shareCard);

    /* 단어 시트 */
    var wordSheet = $('#wordSheet');
    wordSheet.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mode]');
      if (!b || !currentWordKey) return;
      markKey(currentWordKey, b.dataset.mode, b.dataset.value);
      buildWordMarks(currentWordKey);
    });
    $('#btnSpeak').addEventListener('click', function () { if (currentWordKey && state.units[currentWordKey]) speak(state.units[currentWordKey].text, 0.95); });
    $('#btnSpeakSlow').addEventListener('click', function () { if (currentWordKey && state.units[currentWordKey]) speak(state.units[currentWordKey].text, 0.62); });
    $('#btnWordMap').addEventListener('click', function () {
      var u = currentWordKey && state.units[currentWordKey];
      if (u && u.placeId) { showPlace(u.placeId, 1); openSheet('mapSheet'); }
    });

    /* 지도 단계 */
    $('#mapSteps').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-level]');
      if (!b || !MAP.place) return;
      MAP.level = +b.dataset.level;
      $('#mapScale').textContent = scaleText(MAP.level);
      updateStepUI();
      drawMarkers(MAP.place, MAP.level);
      flyTo(MAP.place, MAP.level);
    });

    /* 지도 안의 동작 */
    $('#placeInfo').addEventListener('click', function (e) {
      var v = e.target.closest('[data-goverse]');
      if (v) { goVerse(+v.dataset.goverse); return; }
      var p = e.target.closest('[data-goplace]');
      if (p) showPlace(p.dataset.goplace, 1);
    });
    $('#placeList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-place]');
      if (b) showPlace(b.dataset.place, 1);
    });
    var searchTimer;
    $('#placeSearch').addEventListener('input', function (e) {
      clearTimeout(searchTimer);
      var val = e.target.value;
      searchTimer = setTimeout(function () { renderPlaceList(val); }, 120);
    });

    /* 시트 닫기 */
    document.addEventListener('click', function (e) {
      if (e.target.closest('[data-close-sheet]')) closeSheet();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });

    /* 노트 */
    NOTE_FIELDS.forEach(function (f) { $('#' + f).addEventListener('input', scheduleDraft); });
    $('#btnSaveNote').addEventListener('click', saveNote);
    bindDock();
    setDock(LS.get(KEY + 'dockOpen', false) === true, true);
    $('#notesListBody').addEventListener('click', function (e) {
      var d = e.target.closest('[data-note]');
      if (d) { showNoteDetail(d.dataset.note); return; }
      var del = e.target.closest('[data-delnote]');
      if (del) {
        if (!confirm('이 기록을 삭제할까요?')) return;
        var list = LS.get(KEY + 'notes', []).filter(function (x) { return x.id !== del.dataset.delnote; });
        LS.set(KEY + 'notes', list);
        updateNoteCount();
        renderNotesList();
        toast('기록을 삭제했습니다');
        return;
      }
      var op = e.target.closest('[data-openpass]');
      if (op) {
        var n = LS.get(KEY + 'notes', []).filter(function (x) { return x.id === op.dataset.openpass; })[0];
        if (!n) return;
        closeSheet();
        if (n.custom && n.verses) {
          openPassage({ id: n.passageId, bookNr: 0, chapter: 0, ref: n.ref, refKo: n.refKo, translation: 'CUSTOM', source: 'custom', custom: true, verses: n.verses, koMissing: false }, null);
        } else {
          var m = n.passageId.match(/^(.*)-(\d+)$/);
          if (m) {
            var bk = BOOKS.filter(function (b) { return b.en.toLowerCase().replace(/\s+/g, '-') === m[1]; })[0];
            if (bk) loadChapter(bk.nr, +m[2], null);
          }
        }
      }
    });

    /* 본문 선택 */
    $('#refGo').addEventListener('click', tryRefInput);
    $('#refInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') tryRefInput(); });
    $('#quickChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-nr]');
      if (b) loadChapter(+b.dataset.nr, +b.dataset.ch, null);
    });
    $('#bookTabs').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-tab]');
      if (b) buildBookGrid(b.dataset.tab);
    });
    $('#bookGrid').addEventListener('click', function (e) {
      var b = e.target.closest('[data-nr]');
      if (!b) return;
      var book = byNr(+b.dataset.nr);
      if (book) showChapters(book);
    });
    $('#chapterGrid').addEventListener('click', function (e) {
      var b = e.target.closest('[data-ch]');
      if (b) loadChapter(+b.dataset.nr, +b.dataset.ch, null);
    });
    $('#chapterBack').addEventListener('click', function () {
      $('#chapterPanel').hidden = true;
      $('#bookGrid').hidden = false;
    });

    /* 역본 */
    var sel = $('#transSel');
    if (sel) {
      sel.value = state.translation;
      sel.addEventListener('change', function () {
        state.translation = sel.value;
        LS.set(KEY + 'translation', state.translation);
        if (state.passage && state.passage.bookNr) loadChapter(state.passage.bookNr, state.passage.chapter, null);
      });
    }

    /* 페이지 이탈 시 노트·필기 저장 */
    window.addEventListener('beforeunload', function () { flushDraft(); inkSaveNow(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) { flushDraft(); inkSaveNow(); } });
  }

  function tryRefInput() {
    var v = $('#refInput').value;
    var r = parseRef(v);
    if (!r) { toast('본문을 찾지 못했어요. 예) John 3, 요한복음 3'); return; }
    $('#refInput').value = '';
    loadChapter(r.bookNum, r.chapter, r.verse);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
