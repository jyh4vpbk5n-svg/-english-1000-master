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
  var HL_COLORS = { yellow: '#f9e39a', pink: '#f6c2cd', blue: '#bcdff0', green: '#c8e2ac' };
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
    placeVerses: {},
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
    buildTools();
    buildQuickChips();
    buildBookGrid('ot');
    bindEvents();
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
    wrap.innerHTML = '<button class="tool dict" data-kind="dict" title="뜻·지도 모드로 돌아가기">✋ 사전</button><span class="tool sep"></span>' + TOOLS.map(function (t, i) {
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
    state.tool = t;
    var key = toolKey(t);
    $$('.tool', $('#toolsScroll')).forEach(function (b) {
      if (b.dataset.kind === 'dict') { b.classList.toggle('active', !state.tool); return; }
      var bk = b.dataset.kind === 'hl' ? 'hl:' + b.dataset.color
        : b.dataset.kind === 'sym' ? 'sym:' + b.dataset.sym : b.dataset.kind;
      b.classList.toggle('active', bk === key);
    });
    var hint = $('#toolbarHint');
    var bar = $('#toolbar');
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
    state.passage = p;
    state.marks = LS.get(KEY + 'marks.' + p.id, {});
    state.units = {};
    state.placeVerses = {};
    setTool(null);
    renderPassage();
    applyHeader();
    loadDraft();
    updateNoteCount();
    if (verse) {
      setTimeout(function () { goVerse(verse); }, 220);
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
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
        var key = 'p:' + v + '-' + wi;
        state.units[key] = { text: plain, placeId: g.id };
        html += '<span class="pl" data-v="' + v + '" data-w="' + wi + '" role="button" tabindex="0" aria-label="지명 ' + esc(byPlaceId(g.id).ko) + '">' +
          '<span class="pin" aria-hidden="true">📍</span>' + inner + '</span>';
        wi += words;
        i = end;
      } else if (tk.t === 'word') {
        state.units['w:' + v + '-' + wi] = { text: tk.s };
        html += '<span class="wd" data-v="' + v + '" data-w="' + wi + '" role="button" tabindex="0">' + esc(tk.s) + '</span>';
        wi++;
        i++;
      } else {
        html += esc(tk.s);
        i++;
      }
    }
    return html;
  }

  function renderPassage() {
    var p = state.passage;
    if (!p) return;
    var out = [];
    if (p.koMissing) {
      var msg = p.custom
        ? '한글 본문이 없어 <b>영어로만</b> 보여 드립니다. 한글을 함께 붙여넣으면 절마다 교차로 보여 드려요.'
        : '이 장의 한글 본문을 불러오지 못해 <b>영어로만</b> 보여 드립니다.';
      out.push('<div class="hintbar show" style="margin:8px 2px 4px"><span>' + msg + '</span></div>');
    }
    p.verses.forEach(function (row) {
      var n = row[0], en = row[1], ko = row[2];
      out.push('<div class="verse" data-v="' + n + '" id="v' + n + '">');
      out.push('<button class="vnum" data-v="' + n + '" aria-label="' + n + '절">' + n + '</button>');
      out.push('<div class="vbody">');
      if (ko) out.push('<p class="ko">' + esc(ko) + '</p>');
      if (en) out.push('<p class="en">' + renderEnglish(en, n) + '</p>');
      else out.push('<p class="en missing">영어 본문이 없습니다.</p>');
      out.push('</div></div>');
    });
    reader.innerHTML = out.join('');
    // 지명 → 절 목록
    Object.keys(state.units).forEach(function (k) {
      if (k.indexOf('p:') !== 0) return;
      var u = state.units[k];
      var vn = +k.split(':')[1].split('-')[0];
      (state.placeVerses[u.placeId] = state.placeVerses[u.placeId] || []).push(vn);
    });
    paintAllMarks();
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
  function lookup(text) {
    var raw = String(text || '').trim();
    var low = raw.toLowerCase().replace(/[\u2019']s$/, '').replace(/[^a-z\u2019'-]/g, '');
    if (LEX[low]) return { head: raw, pos: LEX[low].p, mean: LEX[low].m, note: LEX[low].n || '', src: 'lex' };
    if (window.LOOKUP_WORD) {
      var r = null;
      try { r = window.LOOKUP_WORD(raw); } catch (e) {}
      if (r) return { head: r.head || raw, pos: r.pos, mean: r.mean, note: r.note || '', src: 'base' };
    }
    // 기본 복수/과거 추정
    var cands = [];
    if (/ies$/.test(low)) cands.push(low.slice(0, -3) + 'y');
    if (/es$/.test(low)) cands.push(low.slice(0, -2));
    if (/s$/.test(low)) cands.push(low.slice(0, -1));
    if (/ed$/.test(low)) { cands.push(low.slice(0, -2)); cands.push(low.slice(0, -1)); }
    if (/ing$/.test(low)) { cands.push(low.slice(0, -3)); cands.push(low.slice(0, -3) + 'e'); }
    for (var i = 0; i < cands.length; i++) {
      if (LEX[cands[i]]) return { head: cands[i], pos: LEX[cands[i]].p, mean: LEX[cands[i]].m, note: LEX[cands[i]].n || '', src: 'lex' };
    }
    return null;
  }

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
    var info = lookup(u.text);
    var sheet = $('#wordSheet');
    $('#wWord').textContent = u.text;
    $('#wPos').textContent = info && info.pos ? info.pos : '사전';
    $('#wMean').textContent = info && info.mean ? info.mean : '사전에 없는 단어예요. 지명이거나 고유명사일 수 있습니다.';
    var note = $('#wNote');
    if (info && info.note) { note.textContent = info.note; note.hidden = false; }
    else note.hidden = true;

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
     지도
     ============================================================ */
  var MAP = { ready: false, map: null, group: null, place: null, level: 1, mode: 'place', tiles: null };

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
    MAP.tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; OpenStreetMap'
    }).addTo(MAP.map);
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
      m.bindTooltip(q.ko, { direction: 'top', offset: [0, -4] });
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
      .bindTooltip(p.ko, { direction: 'top', offset: [0, -24] });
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
    state.view = v;
    reader.classList.remove('view-both', 'view-en', 'view-ko');
    reader.classList.add('view-' + v);
    $$('#viewSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.view === v); });
    if (!silent) LS.set(KEY + 'view', v);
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

  function draftKey() { return KEY + 'draft.' + (state.passage ? state.passage.id : 'none'); }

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
    toast('오늘의 묵상이 저장되었습니다');
  }

  function updateNoteCount() {
    var list = LS.get(KEY + 'notes', []);
    $('#noteCount').textContent = list.length;
  }

  function renderNotesList() {
    var list = LS.get(KEY + 'notes', []);
    var body = $('#notesListBody');
    $('#notesSub').textContent = list.length ? list.length + '개의 기록' : '날짜별로 저장된 노트';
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
    $('#btnPaste').addEventListener('click', function () { renderRecentCustom(); openSheet('pasteSheet'); });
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

    /* 도구 */
    $('#toolsScroll').addEventListener('click', function (e) {
      var b = e.target.closest('.tool');
      if (!b || b.classList.contains('sep')) return;
      if (b.dataset.kind === 'dict') { setTool(null); return; }
      if (b.dataset.kind === 'hl') setTool({ k: 'hl', color: b.dataset.color, label: { yellow: '노랑', pink: '분홍', blue: '하늘', green: '연두' }[b.dataset.color] });
      else if (b.dataset.kind === 'sym') setTool({ k: 'sym', sym: b.dataset.sym, label: { '△': '하나님', '✝': '예수님', '🕊': '성령님', '♥': '사랑', '⏰': '때', '📍': '장소', '⚡': '대조' }[b.dataset.sym] });
      else setTool({ k: 'erase' });
    });

    /* 본문 탭 */
    reader.addEventListener('click', function (e) {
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
      if (vn) toast('위의 표시 도구를 고른 뒤 절 번호를 누르면 구절 전체가 마킹돼요');
    });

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
    $('#btnNotesList').addEventListener('click', function () { renderNotesList(); openSheet('notesSheet'); });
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

    /* 붙여넣기 */
    ['#pasteEn', '#pasteKo'].forEach(function (sel) {
      $(sel).addEventListener('input', updatePasteInfo);
      $(sel).addEventListener('paste', function () { setTimeout(updatePasteInfo, 60); });
    });
    $('#pasteLoad').addEventListener('click', loadPasted);
    $('#recentCustom').addEventListener('click', function (e) {
      var l = e.target.closest('[data-loadcustom]');
      if (l) {
        var c = LS.get(KEY + 'custom', []).filter(function (x) { return x.id === l.dataset.loadcustom; })[0];
        if (!c) return;
        closeSheet();
        openPassage({ id: c.id, bookNr: 0, chapter: 0, ref: '붙여넣은 본문 · ' + c.verses.length + '절', refKo: c.title, translation: 'CUSTOM', source: 'custom', custom: true, verses: c.verses, koMissing: !c.hasKo }, null);
        LS.set(KEY + 'last', { customId: c.id, ts: Date.now() });
        return;
      }
      var d = e.target.closest('[data-delcustom]');
      if (d) {
        if (!confirm('이 붙여넣은 본문을 지울까요?')) return;
        LS.set(KEY + 'custom', LS.get(KEY + 'custom', []).filter(function (x) { return x.id !== d.dataset.delcustom; }));
        renderRecentCustom();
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

    /* 페이지 이탈 시 노트 저장 */
    window.addEventListener('beforeunload', flushDraft);
    document.addEventListener('visibilitychange', function () { if (document.hidden) flushDraft(); });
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
