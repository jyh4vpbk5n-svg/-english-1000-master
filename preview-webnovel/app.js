/* 장르 웹소설 메이커 — 동작
   저장 규칙: 항목마다 키 하나 (wn.*). 페이지가 처음 열릴 때 저장값을 덮어쓰지 않는다.
   문자열은 그대로, 목록은 JSON 배열로 저장한다. */
(function () {
  'use strict';

  var D = window.WN;
  var NS = 'wn.';
  var $ = function (s, r) { return (r || document).querySelector(s); };

  /* ══════════ 저장 ══════════ */
  function getStr(k, d) {
    try { var v = localStorage.getItem(NS + k); return v === null ? d : v; } catch (e) { return d; }
  }
  function getArr(k) {
    try {
      var v = localStorage.getItem(NS + k);
      if (v === null) return null;
      var a = JSON.parse(v);
      return Array.isArray(a) ? a : null;
    } catch (e) { return null; }
  }
  function putStr(k, v) { try { localStorage.setItem(NS + k, v == null ? '' : String(v)); } catch (e) {} }
  function putArr(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v || [])); } catch (e) {} }
  function del(k) { try { localStorage.removeItem(NS + k); } catch (e) {} }

  /* ══════════ 상태 ══════════ */
  var STARTER_CHARS = [
    { id: '1', role: '여주', name: '윤서', pers: ['상처입은', '자존심 강한'], job: '첼리스트', voice: '띠껍게' },
    { id: '2', role: '남주', name: '도현', pers: ['냉철한', '집착'], job: '재벌 3세', voice: '무뚝뚝하게' }
  ];

  var S = {
    genres: [], era: '', eraCustom: '', seasons: [], moments: [],
    places: [], placeCustom: '',
    chars: [], events: [], customEvents: [],
    twists: [], tones: [], pov: '', len: '', epLen: '', ending: '', motive: '',
    narr: 'webnovel', end: 'p', narrCustom: '', author: '', authorCustom: '',
    endMood: '', endMoodCustom: '', theme: '', themeCustom: '',
    rolled: null,
    voiceDict: [], plan: 0, dirty: false
  };

  function loadChars() {
    var ids = getArr('chars');
    if (!ids) return STARTER_CHARS.map(function (c) { return JSON.parse(JSON.stringify(c)); });
    return ids.map(function (id) {
      return {
        id: String(id),
        role: getStr('c' + id + '.role', '주변인물') || '주변인물',
        name: getStr('c' + id + '.name', ''),
        pers: getArr('c' + id + '.pers') || [],
        job: getStr('c' + id + '.job', ''),
        voice: getStr('c' + id + '.voice', ''),
        note: getStr('c' + id + '.note', ''),
        psy: (function () { try { return JSON.parse(getStr('c' + id + '.psy', 'null')); } catch (e) { return null; } })()
      };
    });
  }

  function load() {
    var g = getArr('genres'), ch = getArr('chars');
    S.genres = g || ['현대 로맨스'];
    S.era = getStr('era', '현대(2020년대)');
    S.eraCustom = getStr('eraCustom', '');
    S.seasons = getArr('seasons') || ['장마철'];
    S.moments = getArr('moments') || [];
    S.places = getArr('places') || ['seoul'];
    S.placeCustom = getStr('placeCustom', '');
    S.chars = loadChars();
    S.events = getArr('events') || ['계약 결혼', '비밀 폭로'];
    S.customEvents = getArr('customEvents') || [];
    S.twists = getArr('twists') || ['신분 반전'];
    S.tones = getArr('tones') || ['달달', '사이다'];
    S.pov = getStr('pov', '1인칭 주인공');
    S.narr = getStr('narr', 'webnovel');
    S.end = getStr('end', 'p');
    S.narrCustom = getStr('narrCustom', '');
    S.author = getStr('author', '');
    S.authorCustom = getStr('authorCustom', '');
    S.endMood = getStr('endMood', '');
    S.endMoodCustom = getStr('endMoodCustom', '');
    S.theme = getStr('theme', '');
    S.themeCustom = getStr('themeCustom', '');
    try { S.rolled = JSON.parse(getStr('rolled', 'null')); } catch (e) { S.rolled = null; }
    S.len = getStr('len', '중편 100~300화');
    S.epLen = getStr('epLen', '화당 5~7천 자 (웹소설 표준)');
    S.ending = getStr('ending', '해피엔딩(결혼·가족)');
    S.motive = getStr('motive', '');
    S.voiceDict = getArr('voiceDict') || [];
    S.plan = parseInt(getStr('plan', '0'), 10) || 0;
    S.dirty = !!(g || ch);
    S.works = getArr('works') || [];
  }

  function touch() { S.dirty = true; }

  /* ══════════ 한국어 조사 ══════════ */
  function isHangul(ch) { var c = ch.charCodeAt(0); return c >= 0xAC00 && c <= 0xD7A3; }
  function hasJong(w) {
    if (!w) return false;
    var ch = w.charAt(w.length - 1);
    if (!isHangul(ch)) return false;
    return (ch.charCodeAt(0) - 0xAC00) % 28 !== 0;
  }
  function isRieul(w) {
    if (!hasJong(w)) return false;
    return (w.charAt(w.length - 1).charCodeAt(0) - 0xAC00) % 28 === 8;
  }
  function j(w, pair) {
    w = String(w || '');
    if (!w) return w;
    if (!isHangul(w.charAt(w.length - 1))) return w;
    switch (pair) {
      case '은는': return w + (hasJong(w) ? '은' : '는');
      case '이가': return w + (hasJong(w) ? '이' : '가');
      case '을를': return w + (hasJong(w) ? '을' : '를');
      case '과와': return w + (hasJong(w) ? '과' : '와');
      case '으로로': return w + (hasJong(w) && !isRieul(w) ? '으로' : '로');
      case '면': return w + (hasJong(w) ? '으면' : '면');
      default: return w;
    }
  }

  /* ══════════ DOM 도우미 ══════════ */
  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function chip(label, on, extra) {
    var b = el('button', 'chip' + (on ? ' on' : '') + (extra ? ' ' + extra : ''), label);
    b.type = 'button';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    return b;
  }
  function chipsRow(items, isOn, onTap, opts) {
    opts = opts || {};
    var row = el('div', 'chips' + (opts.small ? ' small' : '') + (opts.scroll ? ' scroll' : ''));
    items.forEach(function (it) {
      var label = typeof it === 'string' ? it : it.n;
      var b = chip(label, isOn(label));
      b.onclick = function () { onTap(label, b); };
      row.appendChild(b);
    });
    if (opts.custom) {
      var add = el('button', 'chip add', '+ 직접 입력');
      add.type = 'button';
      add.onclick = function () { openCustom(row, add, opts.custom, opts.placeholder); };
      row.appendChild(add);
    }
    return row;
  }
  function openCustom(row, addBtn, cb, placeholder) {
    if (row.querySelector('.customrow')) return;
    addBtn.style.display = 'none';
    var wrap = el('div', 'customrow');
    var inp = document.createElement('input');
    inp.type = 'text';
    inp.maxLength = 24;
    inp.placeholder = placeholder || '직접 입력';
    var ok = el('button', 'mini-ok', '넣기');
    ok.type = 'button';
    var no = el('button', 'mini-no', '취소');
    no.type = 'button';
    function close() { wrap.remove(); addBtn.style.display = ''; }
    ok.onclick = function () {
      var v = inp.value.trim();
      if (v) { cb(v); close(); }
    };
    no.onclick = close;
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } });
    wrap.appendChild(inp); wrap.appendChild(ok); wrap.appendChild(no);
    row.appendChild(wrap);
    setTimeout(function () { inp.focus(); }, 30);
  }
  function toggle(list, v) {
    var i = list.indexOf(v);
    if (i >= 0) list.splice(i, 1); else list.push(v);
    return list;
  }

  /* ══════════ ① 장르 ══════════ */
  function uiGet(k, d) { try { var v = sessionStorage.getItem('ui.' + k); return v === null ? d : v; } catch (e) { return d; } }
  function uiSet(k, v) { try { sessionStorage.setItem('ui.' + k, String(v)); } catch (e) {} }

  function renderGenres() {
    var box = $('#genreBox');
    box.innerHTML = '';
    var cur = parseInt(uiGet('genreGroup', '0'), 10) || 0;
    var tabs = el('div', 'subtabs');
    D.genres.forEach(function (g, i) {
      var b = el('button', 'subtab' + (cur === i ? ' on' : ''), g.group);
      b.type = 'button';
      b.onclick = function () { uiSet('genreGroup', i); renderGenres(); };
      tabs.appendChild(b);
    });
    var allBtn = el('button', 'subtab' + (cur === 99 ? ' on' : ''), '전체');
    allBtn.type = 'button';
    allBtn.onclick = function () { uiSet('genreGroup', 99); renderGenres(); };
    tabs.appendChild(allBtn);
    box.appendChild(tabs);

    D.genres.forEach(function (g, i) {
      if (cur !== 99 && cur !== i) return;
      var sec = el('div', 'group');
      if (cur === 99) sec.appendChild(el('h3', null, g.group));
      var row = chipsRow(g.items, function (n) { return S.genres.indexOf(n) >= 0; }, function (n) {
        toggle(S.genres, n); putArr('genres', S.genres); touch();
        renderGenres(); renderResult();
      });
      sec.appendChild(row);
      box.appendChild(sec);
    });
    var sum = $('#genreSummary');
    sum.textContent = S.genres.length ? '고른 장르 — ' + S.genres.join(' · ') : '아직 고르지 않았어요 — 하나만 골라도 시작됩니다.';
    $('#genreHint').textContent = S.genres.length > 3 ? '장르는 2~3개를 섞을 때 가장 선명해요. 지금은 ' + S.genres.length + '개.' : '';
    $('#genreCount').textContent = S.genres.length ? S.genres.length + '개 선택' : '';
    var totalEl = $('#genreTotal');
    if (totalEl && !totalEl.textContent) {
      var t = 0;
      D.genres.forEach(function (x) { t += x.items.length; });
      totalEl.textContent = t;
    }
  }

  /* ══════════ ② 언제 ══════════ */
  function renderWhen() {
    var eraBox = $('#eraBox'); eraBox.innerHTML = '';
    eraBox.appendChild(chipsRow(D.eras, function (n) { return S.era === n; }, function (n) {
      S.era = (S.era === n) ? '' : n;
      putStr('era', S.era); touch(); renderWhen(); renderResult();
    }, { custom: function (v) { S.eraCustom = v; putStr('eraCustom', v); touch(); renderWhen(); renderResult(); }, placeholder: '시대·연도 직접 입력 (예: 1957년)' }));
    if (S.eraCustom) {
      var rowc = $('#eraBox .chips');
      var c = chip(S.eraCustom, true);
      c.onclick = function () { S.eraCustom = ''; putStr('eraCustom', ''); renderWhen(); renderResult(); };
      rowc.appendChild(c);
    }

    var seaBox = $('#seasonBox'); seaBox.innerHTML = '';
    seaBox.appendChild(chipsRow(D.seasons, function (n) { return S.seasons.indexOf(n) >= 0; }, function (n) {
      if (S.seasons.indexOf(n) < 0 && S.seasons.length >= 2) S.seasons.shift();
      toggle(S.seasons, n);
      putArr('seasons', S.seasons); touch(); renderWhen(); renderResult();
    }));

    var momBox = $('#momentBox'); momBox.innerHTML = '';
    momBox.appendChild(chipsRow(D.moments, function (n) { return S.moments.indexOf(n) >= 0; }, function (n) {
      if (S.moments.indexOf(n) < 0 && S.moments.length >= 2) S.moments.shift();
      toggle(S.moments, n);
      putArr('moments', S.moments); touch(); renderWhen(); renderResult();
    }));

    $('#whenLine').textContent = whenSummary();
  }
  function whenSummary() {
    var p = [];
    if (S.era) p.push(S.era);
    if (S.eraCustom) p.push(S.eraCustom);
    if (S.seasons.length) p.push(S.seasons.join(' · '));
    if (S.moments.length) p.push(S.moments.join(' · '));
    return p.length ? '한 줄로: ' + p.join(' / ') : '시대·계절·시간대를 하나씩 골라 보세요.';
  }

  /* ══════════ ③ 어디서 ══════════ */
  function findPlace(id) {
    var p = null;
    D.places.forEach(function (x) { if (x.id === id) p = x; });
    if (!p) D.virtuals.forEach(function (x) { if (x.id === id) p = x; });
    return p;
  }
  function currentPlace() {
    for (var i = 0; i < S.places.length; i++) { var p = findPlace(S.places[i]); if (p) return p; }
    return null;
  }
  function renderWhere() {
    var rb = $('#realPlaceBox'); rb.innerHTML = '';
    var rrow = el('div', 'chips');
    D.places.forEach(function (p) {
      var b = chip(p.name, S.places.indexOf(p.id) >= 0);
      b.classList.add('city');
      b.onclick = function () { pickPlace(p.id); };
      rrow.appendChild(b);
    });
    rb.appendChild(rrow);

    var vb = $('#virtPlaceBox'); vb.innerHTML = '';
    var vrow = el('div', 'chips');
    D.virtuals.forEach(function (p) {
      var b = chip(p.name, S.places.indexOf(p.id) >= 0, 'virt');
      b.onclick = function () { pickPlace(p.id); };
      vrow.appendChild(b);
    });
    vb.appendChild(vrow);

    var cb = $('#placeCustomBox'); cb.innerHTML = '';
    var inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'wideInput';
    inp.placeholder = '없는 무대는 직접: 예) 가상 왕국 아스텔, 폐쇄된 요양원';
    inp.value = S.placeCustom;
    inp.maxLength = 40;
    inp.addEventListener('change', function () {
      S.placeCustom = inp.value.trim();
      if (S.placeCustom) { S.places = []; putArr('places', S.places); }
      putStr('placeCustom', S.placeCustom); touch(); renderWhere(); renderResult();
    });
    cb.appendChild(inp);

    var cards = $('#placeCards'); cards.innerHTML = '';
    S.places.forEach(function (id) {
      var p = findPlace(id);
      if (p) cards.appendChild(placeCard(p));
    });
    if (!S.places.length) cards.appendChild(el('p', 'hint', '도시를 하나 누르면 그 도시의 기후·거리·밤 풍경·사건 후보가 여기 펼쳐집니다.'));
  }
  function pickPlace(id) {
    var i = S.places.indexOf(id);
    if (i >= 0) S.places.splice(i, 1);
    else {
      if (S.places.length >= 2) S.places.shift();
      S.places.push(id);
    }
    putArr('places', S.places); touch(); renderWhere(); renderResult();
  }
  function placeCard(p) {
    var card = el('article', 'placecard');
    var top = el('div', 'pc-top');
    var nm = el('div', 'pc-name', p.name);
    nm.appendChild(el('em', null, p.sub));
    top.appendChild(nm);
    var x = el('button', 'pc-x', '✕');
    x.type = 'button';
    x.title = '이 무대 빼기';
    x.onclick = function () { pickPlace(p.id); };
    top.appendChild(x);
    card.appendChild(top);

    [['기후', p.climate], ['분위기', p.mood], ['거리', p.street], ['밤', p.night]].forEach(function (row) {
      var line = el('p', 'pc-line');
      line.appendChild(el('b', null, row[0]));
      line.appendChild(document.createTextNode(row[1]));
      card.appendChild(line);
    });
    var rule = el('p', 'pc-rule');
    rule.appendChild(el('b', null, '규칙 한 줄'));
    rule.appendChild(document.createTextNode(p.rule));
    card.appendChild(rule);

    var ideas = el('div', 'pc-ideas');
    ideas.appendChild(el('span', 'pc-ideas-label', '사건 후보 (눌러서 담기)'));
    var irow = el('div', 'chips small');
    p.ideas.forEach(function (idea) {
      var b = chip(idea, S.customEvents.indexOf(idea) >= 0, 'idea');
      b.onclick = function () {
        if (S.customEvents.indexOf(idea) < 0) {
          S.customEvents.push(idea);
          putArr('customEvents', S.customEvents);
          if (S.events.indexOf(idea) < 0) { S.events.push(idea); putArr('events', S.events); }
          touch(); renderWhere(); renderWhat(); renderResult();
        }
      };
      irow.appendChild(b);
    });
    ideas.appendChild(irow);
    card.appendChild(ideas);

    var fit = el('p', 'pc-fit');
    fit.appendChild(el('b', null, '어울리는 장르'));
    fit.appendChild(document.createTextNode(p.fit.join(' · ')));
    card.appendChild(fit);
    return card;
  }

  /* ══════════ ④ 누가 ══════════ */
  function roleLabel(r) {
    return ({ '주인공': '주인공', '여주': '그녀', '남주': '그', '조력자': '조력자', '라이벌': '라이벌', '빌런': '빌런', '주변인물': '그 사람' })[r] || '그';
  }
  function nameOf(c) {
    if (!c) return '주인공';
    var name = (c.name || '').trim();
    var job = (c.job || '').trim();
    if (job && name) return job + ' ' + name;
    if (name) return name;
    if (job) return '무명의 ' + job;
    return roleLabel(c.role);
  }
  function prot() {
    var f = S.chars.filter(function (c) { return c.role === '주인공'; })[0];
    if (!f) f = S.chars.filter(function (c) { return c.role === '여주'; })[0];
    if (!f) f = S.chars.filter(function (c) { return c.role === '남주'; })[0];
    return f || S.chars[0] || null;
  }
  function partner() {
    var a = prot();
    if (!a) return null;
    var other = S.chars.filter(function (c) { return c.id !== a.id; });
    var f = other.filter(function (c) { return c.role === '남주' || c.role === '여주'; })[0];
    return f || other[0] || null;
  }
  function saveCharFields(c) {
    putStr('c' + c.id + '.role', c.role);
    putStr('c' + c.id + '.name', c.name || '');
    putArr('c' + c.id + '.pers', c.pers || []);
    putStr('c' + c.id + '.job', c.job || '');
    putStr('c' + c.id + '.voice', c.voice || '');
    putStr('c' + c.id + '.note', c.note || '');
    putStr('c' + c.id + '.psy', c.psy ? JSON.stringify(c.psy) : '');
  }
  function saveChar(c) {
    putArr('chars', S.chars.map(function (x) { return x.id; }));
    saveCharFields(c);
  }
  function saveAllChars() {
    putArr('chars', S.chars.map(function (x) { return x.id; }));
    S.chars.forEach(saveCharFields);
  }
  function addChar() {
    var max = 0;
    S.chars.forEach(function (c) { max = Math.max(max, parseInt(c.id, 10) || 0); });
    var c = { id: String(max + 1), role: S.chars.length ? '주변인물' : '여주', name: '', pers: [], job: '', voice: '' };
    S.chars.push(c);
    saveAllChars(); touch(); renderWho(); renderResult();
    setTimeout(function () {
      var card = document.querySelector('.charcard[data-id="' + c.id + '"]');
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }
  function removeChar(id) {
    S.chars = S.chars.filter(function (c) { return c.id !== id; });
    ['role', 'name', 'pers', 'job', 'voice', 'note', 'psy'].forEach(function (f) { del('c' + id + '.' + f); });
    saveAllChars();
    touch(); renderWho(); renderResult();
  }

  function renderWho() {
    var box = $('#charBox'); box.innerHTML = '';
    if (!S.chars.length) box.appendChild(el('p', 'hint', '인물 카드를 하나 더해 보세요. 최소 한 명은 있어야 로그라인이 만들어집니다.'));
    S.chars.forEach(function (c) { box.appendChild(charCard(c)); });
    renderRolled();
  }

  function charCard(c) {
    var card = el('article', 'charcard');
    card.dataset.id = c.id;

    var top = el('div', 'cc-top');
    var role = el('span', 'cc-role', c.role);
    var nameIn = document.createElement('input');
    nameIn.type = 'text';
    nameIn.className = 'cc-name';
    nameIn.value = c.name || '';
    nameIn.placeholder = '이름';
    nameIn.maxLength = 16;
    nameIn.addEventListener('change', function () {
      c.name = nameIn.value.trim(); saveChar(c); touch(); renderResult();
    });
    var delBtn = el('button', 'cc-del', '✕');
    delBtn.type = 'button';
    delBtn.title = '이 인물 빼기';
    delBtn.onclick = function () {
      if (delBtn.dataset.arm === '1') { removeChar(c.id); return; }
      delBtn.dataset.arm = '1'; delBtn.textContent = '빼기?';
      setTimeout(function () { delBtn.dataset.arm = ''; delBtn.textContent = '✕'; }, 6000);
    };
    top.appendChild(role); top.appendChild(nameIn); top.appendChild(delBtn);
    card.appendChild(top);

    // 역할
    card.appendChild(el('label', 'cc-label', '역할'));
    card.appendChild(chipsRow(D.roles, function (n) { return c.role === n; }, function (n) {
      c.role = n; saveChar(c); touch(); renderWho(); renderResult();
    }, { small: true }));

    // 성격
    var persLabel = el('label', 'cc-label', '성격 ');
    var cnt = el('i', 'cc-count', (c.pers.length || 0) + '/3');
    persLabel.appendChild(cnt);
    card.appendChild(persLabel);
    card.appendChild(chipsRow(D.personalities, function (n) { return c.pers.indexOf(n) >= 0; }, function (n) {
      if (c.pers.indexOf(n) < 0 && c.pers.length >= 3) {
        cnt.textContent = '3개까지예요';
        setTimeout(function () { cnt.textContent = c.pers.length + '/3'; }, 1600);
        return;
      }
      toggle(c.pers, n); saveChar(c); touch();
      cnt.textContent = c.pers.length + '/3';
      document.querySelectorAll('.charcard[data-id="' + c.id + '"] .chip').forEach(function (b) {
        if (D.personalities.indexOf(b.textContent) >= 0) {
          var on = c.pers.indexOf(b.textContent) >= 0;
          b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
        }
      });
      renderResult();
    }, { small: true }));

    // 직업
    card.appendChild(el('label', 'cc-label', '직업'));
    var jb = el('div', 'cc-job');
    var filt = document.createElement('input');
    filt.type = 'text';
    filt.className = 'cc-filter';
    filt.placeholder = '직업 검색 (예: 의사)';
    jb.appendChild(filt);
    var jobBox = el('div', 'chips small jobbox');
    var hints = jobHints();
    var jobs = D.jobs.slice().sort(function (a, b) {
      var ia = hints.indexOf(a) < 0 ? 99 : hints.indexOf(a);
      var ib = hints.indexOf(b) < 0 ? 99 : hints.indexOf(b);
      return ia - ib;
    });
    jobs.forEach(function (n) {
      var b = chip(n, c.job === n);
      b.onclick = function () {
        c.job = (c.job === n) ? '' : n;
        saveChar(c); touch();
        jobBox.querySelectorAll('.chip').forEach(function (x) {
          if (D.jobs.indexOf(x.textContent) >= 0) {
            var on = c.job === x.textContent;
            x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false');
          }
        });
        renderResult();
      };
      jobBox.appendChild(b);
    });
    var addJob = el('button', 'chip add', '+ 직접 입력');
    addJob.type = 'button';
    addJob.onclick = function () {
      openCustom(jobBox, addJob, function (v) {
        c.job = v; saveChar(c); touch(); renderWho(); renderResult();
      }, '직업 직접 입력');
    };
    jobBox.appendChild(addJob);
    filt.addEventListener('input', function () {
      var q = filt.value.trim();
      jobBox.querySelectorAll('.chip').forEach(function (b) {
        b.style.display = (!q || b.textContent.indexOf(q) >= 0) ? '' : 'none';
      });
    });
    jb.appendChild(jobBox);
    card.appendChild(jb);

    // 말투
    card.appendChild(el('label', 'cc-label', '말투 톤'));
    var voices = D.voices.map(function (v) { return v.n; });
    var customVoices = S.voiceDict.filter(function (v) { return voices.indexOf(v) < 0; });
    var allVoices = customVoices.concat(voices);
    var vBox = el('div', 'chips small voicebox');
    allVoices.forEach(function (n) {
      var b = chip(n, c.voice === n, customVoices.indexOf(n) >= 0 ? 'custom' : '');
      b.onclick = function () {
        c.voice = (c.voice === n) ? '' : n;
        saveChar(c); touch();
        vBox.querySelectorAll('.chip').forEach(function (x) {
          var on = c.voice === x.textContent;
          x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        renderResult();
      };
      vBox.appendChild(b);
    });
    var addV = el('button', 'chip add', '+ 직접 입력');
    addV.type = 'button';
    addV.onclick = function () {
      openCustom(vBox, addV, function (v) {
        if (S.voiceDict.indexOf(v) < 0) { S.voiceDict.unshift(v); putArr('voiceDict', S.voiceDict); }
        c.voice = v; saveChar(c); touch(); renderWho(); renderResult();
      }, '말투 직접 입력 (예: 새침하게)');
    };
    vBox.appendChild(addV);
    card.appendChild(vBox);

    if (c.psy) card.appendChild(el('p', 'cc-note', '심리 — ' + c.psy.n + ' (' + c.psy.d + ')'));
    if (c.note) card.appendChild(el('p', 'cc-note', '숨은 결핍 — ' + c.note));
    if (c.voice) card.appendChild(el('p', 'cc-voice', voicePlain(c)));

    return card;
  }
  function jobHints() {
    var out = [];
    var famMap = { '현대 로맨스': 'rom', '재벌·오피스 로맨스': 'rom', '계약결혼': 'rom', '캠퍼스·학원물': 'rom', '회귀 로판': 'rom', '빙의 로판': 'rom', '육아물': 'rom', '아카데미 로판': 'rom', '피폐물': 'rom', '역하렘': 'rom', '오메가버스': 'rom', '재회·첫사랑': 'rom', '범죄·추리 스릴러': 'mys', '심리 스릴러': 'mys', '오컬트·괴담': 'mys', '서바이벌·데스게임': 'mys', '의학 스릴러': 'mys', '법정·정치물': 'mys', '사이버 범죄': 'mys', '정통 판타지': 'fan', '헌터·게이트': 'fan', '시스템·상태창': 'fan', '아포칼립스': 'fan', '사이버펑크': 'fan', '우주·SF': 'fan', '이세계 생존': 'fan', '탑·던전 공략': 'fan', '정통 무협': 'mur', '퓨전 무협': 'mur', '선협·수선': 'mur', '사극·궁중암투': 'mur', '대체역사·타임슬립': 'mur', '조선 로맨스': 'mur', '일상·힐링': 'day', '촌캉스·시골귀농': 'day', '요리·카페물': 'day', '스포츠 성장': 'day', '예능·아이돌물': 'day', '가족·성장 드라마': 'day', '청소년 성장물': 'day', '음악·예술': 'day', '반려동물': 'day' };
    S.genres.forEach(function (g) {
      var fam = famMap[g];
      if (fam && D.jobHints[fam]) D.jobHints[fam].forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); });
    });
    return out;
  }

  /* ══════════ ⑤ 무엇을 ══════════ */
  function renderWhat() {
    var box = $('#eventBox'); box.innerHTML = '';
    var custom = S.customEvents.filter(function (x) { return !D.events.some(function (e) { return e.n === x; }); });
    var row = el('div', 'chips');
    var allEv = uiGet('eventAll', '0') === '1';
    var shown = allEv ? D.events : D.events.slice(0, 12);
    shown.forEach(function (e) {
      var b = chip(e.n, S.events.indexOf(e.n) >= 0);
      b.onclick = function () { toggle(S.events, e.n); putArr('events', S.events); touch(); renderWhat(); renderResult(); };
      row.appendChild(b);
    });
    // 이미 고른 사건이 접힌 목록에 있으면 함께 보여준다
    D.events.slice(12).forEach(function (e) {
      if (allEv || S.events.indexOf(e.n) < 0) return;
      var b = chip(e.n, true);
      b.onclick = function () { toggle(S.events, e.n); putArr('events', S.events); touch(); renderWhat(); renderResult(); };
      row.appendChild(b);
    });
    var moreEv = el('button', 'chip add', allEv ? '접기' : '전체 ' + (D.events.length) + '개 보기');
    moreEv.type = 'button';
    moreEv.onclick = function () { uiSet('eventAll', allEv ? '0' : '1'); renderWhat(); };
    row.appendChild(moreEv);
    custom.forEach(function (n) {
      var b = chip(n, S.events.indexOf(n) >= 0, 'custom');
      b.onclick = function () { toggle(S.events, n); putArr('events', S.events); touch(); renderWhat(); renderResult(); };
      row.appendChild(b);
    });
    var add = el('button', 'chip add', '+ 직접 입력');
    add.type = 'button';
    add.onclick = function () {
      openCustom(row, add, function (v) {
        if (S.customEvents.indexOf(v) < 0) { S.customEvents.push(v); putArr('customEvents', S.customEvents); }
        if (S.events.indexOf(v) < 0) { S.events.push(v); putArr('events', S.events); }
        touch(); renderWhat(); renderResult();
      }, '사건 직접 입력 (예: 옥탑방 화재)');
    };
    row.appendChild(add);
    box.appendChild(row);
    var n = S.events.length;
    $('#eventHint').textContent = n === 0 ? '사건을 하나는 골라 주세요. 로그라인의 뼈대가 됩니다.'
      : n > 3 ? '사건이 ' + n + '개면 로그라인이 길어져요. 1~3개가 가장 또렷합니다.' : '';
    $('#eventCount').textContent = n ? n + '개 선택' : '';
    renderRolled();
  }

  /* ══════════ ⑥ 어떻게 & 왜 ══════════ */
  function renderHow() {
    var twBox = $('#twistBox'); twBox.innerHTML = '';
    twBox.appendChild(chipsRow(D.twists.map(function (t) { return t.n; }), function (n) { return S.twists.indexOf(n) >= 0; }, function (n) {
      if (n === '반전 없음') {
        S.twists = ['반전 없음'];
      } else {
        S.twists = S.twists.filter(function (x) { return x !== '반전 없음'; });
        if (S.twists.indexOf(n) < 0 && S.twists.length >= 2) S.twists.shift();
        toggle(S.twists, n);
      }
      putArr('twists', S.twists); touch(); renderHow(); renderResult();
    }));
    $('#twistHint').textContent = S.twists.length > 1 ? '복합 반전이에요. 로그라인이 길어지니 1개를 권합니다.' : '';

    var tnBox = $('#toneBox'); tnBox.innerHTML = '';
    tnBox.appendChild(chipsRow(D.tones.map(function (t) { return t.n; }), function (n) { return S.tones.indexOf(n) >= 0; }, function (n) {
      if (S.tones.indexOf(n) < 0 && S.tones.length >= 2) S.tones.shift();
      toggle(S.tones, n); putArr('tones', S.tones); touch(); renderHow(); renderResult();
    }));

    var lnBox = $('#lenBox'); lnBox.innerHTML = '';
    lnBox.appendChild(chipsRow(D.lengths.map(function (l) { return l.n; }), function (n) { return S.len === n; }, function (n) {
      S.len = (S.len === n) ? '' : n; putStr('len', S.len); touch(); renderHow(); renderResult();
    }));
    var l = D.lengths.filter(function (x) { return x.n === S.len; })[0];
    $('#lenHint').textContent = l ? l.density : '';

    var epBox = $('#epLenBox'); epBox.innerHTML = '';
    epBox.appendChild(chipsRow(D.epLens, function (n) { return S.epLen === n; }, function (n) {
      S.epLen = (S.epLen === n) ? '' : n; putStr('epLen', S.epLen); touch(); renderHow(); renderResult();
    }));

    var enBox = $('#endingBox'); enBox.innerHTML = '';
    enBox.appendChild(chipsRow(D.endings.map(function (e) { return e.n; }), function (n) { return S.ending === n; }, function (n) {
      S.ending = (S.ending === n) ? '' : n; putStr('ending', S.ending); touch(); renderHow(); renderResult();
    }));
    var en = D.endings.filter(function (x) { return x.n === S.ending; })[0];
    $('#endingHint').textContent = en ? en.note : '';

    var mb = $('#endMoodBox');
    if (mb) {
      mb.innerHTML = '';
      mb.appendChild(chipsRow(D.endMoods.map(function (x) { return x.n; }), function (n) { return S.endMood === n; }, function (n) {
        S.endMood = (S.endMood === n) ? '' : n; putStr('endMood', S.endMood); touch(); renderHow(); renderResult();
      }, { custom: function (v) {
        S.endMoodCustom = v; S.endMood = 'custom'; putStr('endMoodCustom', v); putStr('endMood', 'custom');
        touch(); renderHow(); renderResult();
      }, placeholder: '결말 정서 직접 입력 (예: 씁쓸한 웃음)' }));
      if (S.endMood === 'custom' && S.endMoodCustom) {
        var cm = chip(S.endMoodCustom + ' ✕', true, 'custom');
        cm.onclick = function () { S.endMoodCustom = ''; S.endMood = ''; putStr('endMoodCustom', ''); putStr('endMood', ''); renderHow(); renderResult(); };
        mb.querySelector('.chips').appendChild(cm);
      }
      var mh = $('#endMoodHint');
      if (mh) {
        var mo = moodObj();
        mh.textContent = mo ? mo.d + ' — 마지막 장면: ' + mo.line : '결말의 정서를 고르면 1~4안의 마지막 장면 힌트가 달라집니다.';
      }
    }

    var tb = $('#themeBox');
    if (tb) {
      tb.innerHTML = '';
      var groups = {};
      var order = [];
      D.themes.forEach(function (x) {
        if (!groups[x.g]) { groups[x.g] = []; order.push(x.g); }
        groups[x.g].push(x);
      });
      var tcur = parseInt(uiGet('themeGroup', '0'), 10) || 0;
      var ttabs = el('div', 'subtabs');
      order.forEach(function (g, i) {
        var b = el('button', 'subtab' + (tcur === i ? ' on' : ''), g);
        b.type = 'button';
        b.onclick = function () { uiSet('themeGroup', i); renderHow(); };
        ttabs.appendChild(b);
      });
      tb.appendChild(ttabs);
      var sel = order[tcur] || order[0];
      var gs = el('div', 'tgroup');
      var row = el('div', 'chips');
      (groups[sel] || []).forEach(function (x) {
        var b = chip(x.n, S.theme === x.n, 'theme');
        b.title = x.d;
        b.onclick = function () {
          S.theme = (S.theme === x.n) ? '' : x.n; putStr('theme', S.theme); touch(); renderHow(); renderResult();
        };
        row.appendChild(b);
      });
      gs.appendChild(row);
      tb.appendChild(gs);
      var customRow = el('div', 'chips');
      var addT = el('button', 'chip add', '+ 직접 입력');
      addT.type = 'button';
      addT.onclick = function () {
        openCustom(customRow, addT, function (v) {
          S.themeCustom = v; S.theme = 'custom'; putStr('themeCustom', v); putStr('theme', 'custom');
          touch(); renderHow(); renderResult();
        }, '주제 직접 입력 (예: 아버지가 미안해할 것 같아서)');
      };
      customRow.appendChild(addT);
      if (S.theme === 'custom' && S.themeCustom) {
        var cm2 = chip(S.themeCustom + ' ✕', true, 'custom');
        cm2.onclick = function () { S.themeCustom = ''; S.theme = ''; putStr('themeCustom', ''); putStr('theme', ''); renderHow(); renderResult(); };
        customRow.appendChild(cm2);
      }
      tb.appendChild(customRow);
      var th = $('#themeHint');
      if (th) {
        var to = themeObj();
        th.textContent = to ? '주제 문장: ' + to.line + ' · 갈등 축: ' + to.conflict : '핵심 메시지를 고르면 로그라인 옆에 주제 문장과 갈등 축이 붙습니다.';
      }
    }

    var m = $('#motive');
    if (document.activeElement !== m) m.value = S.motive;
    $('#motiveCount').textContent = (S.motive || '').length + ' / 60';
  }

  /* ══════════ 문체 · 어미 · 시점 ══════════ */
  function narrKey() {
    var k = S.narr;
    if (k === 'custom') return 'literary';
    return k || 'webnovel';
  }
  function endIndex() { return { p: 0, l: 1, c: 2, y: 3 }[S.end] || 0; }
  function narrLabel() {
    if (S.narr === 'custom') return S.narrCustom || '직접 입력 문체';
    var o = D.narr.filter(function (x) { return x.key === S.narr; })[0];
    return o ? o.icon + ' ' + o.n : '속도감 있는 웹소설체';
  }
  function endLabel() {
    var o = D.ends.filter(function (x) { return x.key === S.end; })[0];
    return o ? o.n : '~했다';
  }
  function pred(key, ei) {
    var a = D.pred[key];
    if (!a) return '';
    return a[typeof ei === 'number' ? ei : endIndex()] || a[0];
  }
  function moodObj() {
    if (!S.endMood) return null;
    if (S.endMood === 'custom') {
      return { n: S.endMoodCustom || '직접 입력', d: '직접 정한 정서', line: (S.endMoodCustom || '조용한 여운') + ' — 그 정서로 마지막 장면을 닫는다.' };
    }
    return D.endMoods.filter(function (x) { return x.n === S.endMood; })[0] || null;
  }
  function themeObj() {
    if (!S.theme) return null;
    if (S.theme === 'custom') {
      return { n: S.themeCustom || '직접 입력', d: '직접 정한 주제', line: S.themeCustom || '이 이야기가 남기려는 한 문장', conflict: '주인공이 믿는 것과 세상이 요구하는 것' };
    }
    return D.themes.filter(function (x) { return x.n === S.theme; })[0] || null;
  }
  function authorObj() {
    if (!S.author) return null;
    if (S.author === 'custom') {
      var fallback = (D.narrClose[narrKey()] || D.narrClose.webnovel);
      return {
        id: 'custom', name: S.authorCustom || '내가 고른 작가', works: '',
        formula: '직접 지정한 작가', style: '—', device: '—',
        close: fallback, sample: ''
      };
    }
    return D.authors.filter(function (a) { return a.id === S.author; })[0] || null;
  }
  function sayOf(c) {
    if (c && c.voice && D.voiceSay[c.voice]) return D.voiceSay[c.voice];
    return '여기서 끝낼 생각은 없어요.';
  }
  function povSubject(c) {
    if (S.pov === '1인칭 주인공' || S.pov === '1인칭 관찰자') return '나는';
    return j(nameOf(c), '은는');
  }
  function fillScene(tpl, ctx) {
    ctx = ctx || {};
    var c = ctx.char || prot();
    var p = currentPlace();
    var placeTxt = ctx.place || placeP();
    return String(tpl)
      .replace(/\{TIME\}/g, ctx.time || seasonP() || momentP() || (p ? p.short : '그날'))
      .replace(/\{PLACE\}/g, placeTxt)
      .replace(/\{SUBJ\}/g, povSubject(c))
      .replace(/\{NAME_SUBJ\}/g, j(nameOf(c), '이가'))
      .replace(/\{NAME_OBJ\}/g, j(nameOf(c), '을를'))
      .replace(/\{NAME\}/g, nameOf(c))
      .replace(/\{SAY\}/g, ctx.say || sayOf(c))
      .replace(/\{EVENT\}/g, eventName())
      .replace(/\{HOOK\}/g, twistShort() || '아무도 모르는 일')
      .replace(/\{P:([^}]+)\}/g, function (_, k) { return pred(k); });
  }
  function sceneLines(ctx) {
    ctx = ctx || {};
    var c = ctx.char || prot();
    var tpls = D.sceneTpl[narrKey()] || D.sceneTpl.webnovel;
    var out = tpls.map(function (t) { return fillScene(t, ctx); });
    if (S.pov === '1인칭 관찰자' && !ctx.noExtra) {
      out.splice(2, 0, '나는 ' + j(nameOf(c), '을를') + ' 오래 ' + pred('바라보다') + '.');
    } else if (S.pov === '전지적 작가' && !ctx.noExtra) {
      var pt = ctx.partner || partner();
      if (pt) out.push('그러나 ' + j(nameOf(pt), '은는') + ' 그 밤의 일을 아직 ' + (endIndex() === 2 ? '모른다' : endIndex() === 3 ? '몰라요' : '몰랐다') + '.');
    }
    var au = authorObj();
    if (au && !ctx.noAuthor) out.push(au.sample);
    return out;
  }
  function renderNarr() {
    var nb = $('#narrBox'); nb.innerHTML = '';
    var items = D.narr.map(function (x) { return x.icon + ' ' + x.n; });
    nb.appendChild(chipsRow(items, function (n) {
      var o = D.narr.filter(function (x) { return (x.icon + ' ' + x.n) === n; })[0];
      return !!o && S.narr === o.key && !(S.narr === 'custom');
    }, function (n) {
      var o = D.narr.filter(function (x) { return (x.icon + ' ' + x.n) === n; })[0];
      if (!o) return;
      S.narr = (S.narr === o.key) ? '' : o.key;
      if (S.narr === '') S.narr = 'webnovel';
      putStr('narr', S.narr); touch(); renderNarr(); renderResult();
    }, { custom: function (v) {
      S.narrCustom = v; S.narr = 'custom'; putStr('narrCustom', v); putStr('narr', 'custom');
      touch(); renderNarr(); renderResult();
    }, placeholder: '문체 직접 입력 (예: 번역체)' }));
    if (S.narr === 'custom' && S.narrCustom) {
      var cc = chip(S.narrCustom + ' ✕', true, 'custom');
      cc.onclick = function () { S.narrCustom = ''; S.narr = 'webnovel'; putStr('narrCustom', ''); putStr('narr', S.narr); renderNarr(); renderResult(); };
      nb.querySelector('.chips').appendChild(cc);
    }
    $('#narrHint').textContent = S.narr === 'custom'
      ? '직접 적은 문체는 기본 문학체 결에 얹어 문장을 만듭니다.'
      : '같은 설정도 문체에 따라 문장이 통째로 달라집니다.';

    var eb = $('#endBox'); eb.innerHTML = '';
    eb.appendChild(chipsRow(D.ends.map(function (x) { return x.n; }), function (n) {
      var o = D.ends.filter(function (x) { return x.n === n; })[0];
      return !!o && S.end === o.key;
    }, function (n) {
      var o = D.ends.filter(function (x) { return x.n === n; })[0];
      if (!o) return;
      S.end = o.key; putStr('end', S.end); touch(); renderNarr(); renderResult();
    }));

    // 거장 스타일
    var ab = $('#authorBox');
    if (ab) {
      ab.innerHTML = '';
      var agroups = {};
      var aorder = [];
      D.authors.forEach(function (a) {
        var g = a.g || '기타';
        if (!agroups[g]) { agroups[g] = []; aorder.push(g); }
        agroups[g].push(a);
      });
      var acur = parseInt(uiGet('authorGroup', '0'), 10) || 0;
      var atabs = el('div', 'subtabs');
      aorder.forEach(function (g, i) {
        var b = el('button', 'subtab' + (acur === i ? ' on' : ''), g);
        b.type = 'button';
        b.onclick = function () { uiSet('authorGroup', i); renderNarr(); };
        atabs.appendChild(b);
      });
      ab.appendChild(atabs);
      var arow = el('div', 'chips');
      var list = agroups[aorder[acur]] || [];
      list.forEach(function (a) {
        var b = chip(a.name, S.author === a.id, 'author');
        b.title = a.works + ' — ' + a.formula;
        b.onclick = function () {
          S.author = (S.author === a.id) ? '' : a.id;
          putStr('author', S.author); touch(); renderNarr(); renderResult();
        };
        arow.appendChild(b);
      });
      var none = chip('없음', !S.author);
      none.onclick = function () { S.author = ''; putStr('author', ''); touch(); renderNarr(); renderResult(); };
      arow.appendChild(none);

      var addA = el('button', 'chip add', '+ 직접 입력');
      addA.type = 'button';
      addA.onclick = function () {
        openCustom(arow, addA, function (v) {
          S.authorCustom = v; S.author = 'custom';
          putStr('authorCustom', v); putStr('author', 'custom');
          touch(); renderNarr(); renderResult();
        }, '작가 이름 직접 입력');
      };
      arow.appendChild(addA);
      ab.appendChild(arow);
      var cntEl = $('#authorCount');
      if (cntEl) cntEl.textContent = D.authors.length + '명';
      var ac = $('#authorCard');
      if (ac) {
        ac.innerHTML = '';
        var au = authorObj();
        if (au) {
          ac.className = 'author-card on';
          var top = el('div', 'ac-top');
          top.appendChild(el('strong', null, au.name));
          top.appendChild(el('span', 'ac-works', au.works));
          ac.appendChild(top);
          var rows = [['서사 공식', au.formula], ['문체', au.style], ['핵심 장치', au.device]];
          rows.forEach(function (r) {
            var line = el('p', 'ac-line');
            line.appendChild(el('b', null, r[0]));
            line.appendChild(document.createTextNode(r[1]));
            ac.appendChild(line);
          });
          ac.appendChild(el('p', 'hint', '이 작가의 결은 로그라인 마무리와 장면 맛보기에 함께 얹힙니다.'));
        } else {
          ac.className = 'author-card';
          ac.appendChild(el('p', 'hint', '작가를 고르면 서사 공식·문체·장치가 카드로 표시되고, 1~4안에 그 결이 섞입니다.'));
        }
      }
    }

    // 분량 · 호흡
    var sb2 = $('#scaleBox');
    if (sb2) {
      sb2.innerHTML = '';
      sb2.appendChild(chipsRow(D.lengths.map(function (x) { return x.n; }), function (n) { return S.len === n; }, function (n) {
        S.len = (S.len === n) ? '' : n; putStr('len', S.len); touch(); renderNarr(); renderResult();
      }));
      var sl = D.lengths.filter(function (x) { return x.n === S.len; })[0];
      var sh = $('#scaleHint');
      if (sh) sh.textContent = sl ? sl.density : '분량을 고르면 회차 구성과 갈등 밀도가 함께 바뀝니다.';
    }

    var pb = $('#povBox'); pb.innerHTML = '';
    pb.appendChild(chipsRow(D.povs.map(function (x) { return x.n; }), function (n) { return S.pov === n; }, function (n) {
      S.pov = (S.pov === n) ? '' : n; putStr('pov', S.pov); touch(); renderNarr(); renderResult();
    }));
  }

  /* ══════════ 🎲 즉석 창조 ══════════ */
  var SURNAMES = ['김','이','박','최','정','강','조','윤','장','임','한','오','서','신','권','황','안','송','류','전','홍','고','문','손','배','백','허','유','남','심','노','하','곽','성','차','주','우','구','민','진','지','엄','채','원','천','방','공','현','함'];
  var GIVEN_F = ['서윤','하린','예린','수아','다은','지안','유나','채원','소민','아현','은서','주아','나연','세아','하윤','윤슬','도연','미르','가온','시은'];
  var GIVEN_M = ['도현','지후','민재','시우','준서','현우','건우','태오','재윤','성민','규현','동하','승우','우진','도윤','하준','이안','정우','시현','태윤'];
  var GIVEN_OLD_F = ['연수','계향','옥란','소저','하연','초희','명주','설란','은화','정옥'];
  var GIVEN_OLD_M = ['서겸','무영','도경','정후','상헌','경수','태윤','덕수','만복','창의'];
  var SECRETS = [
    '가족을 잃은 뒤로 웃는 법을 잊었다', '정체를 숨기고 남의 이름으로 산다',
    '빚을 갚으려고 웃는 얼굴을 팔았다', '배신당한 뒤로 사람을 믿지 않는다',
    '한 번의 거짓말이 삶 전체를 바꿨다', '되찾아야 할 것이 하나 있다',
    '기억의 일부가 비어 있다', '사랑하는 사람에게 말하지 못한 일이 있다',
    '이 도시를 떠나야 하는 이유가 있다', '자기가 저지른 일을 아무도 모른다',
    '누군가를 지키려고 스스로 악역이 되었다', '돈보다 급한 것이 있다',
    '한 번 죽을 고비를 넘겼다', '남의 삶을 대신 살고 있다',
    '그날의 일을 혼자 기억하고 있다', '이름을 바꾸고 살아왔다'
  ];
  var PSY_CHAR = [
    { n:'인정욕구', d:'칭찬에 목마르다', hook:'잘 보이려는 순간마다 더 위험한 선택을 한다' },
    { n:'열등감과 비교의식', d:'늘 누군가와 자기를 견준다', hook:'자기보다 나은 사람 앞에서만 실수를 한다' },
    { n:'죄책감과 속죄', d:'자기 탓이라 믿는 일이 있다', hook:'좋은 일이 생길수록 스스로를 벌하려 한다' },
    { n:'버림받을까 두려운 애착', d:'먼저 떠나려는 습관', hook:'가까워질수록 먼저 밀어내는 장면에서 독자가 아파진다' },
    { n:'들키고 싶지 않은 이중성', d:'두 개의 이름으로 산다', hook:'한 번의 실수가 모든 관계를 무너뜨리는 긴장' },
    { n:'억눌린 분노와 체념', d:'참고 또 참아 왔다', hook:'언제 터질지 모르는 폭발을 독자가 기다린다' },
    { n:'구원받고 싶은 고독', d:'아무도 모르게 도움을 기다린다', hook:'도움을 거절하면서도 손을 놓지 못하는 장면' },
    { n:'완벽해야 한다는 강박', d:'실수를 인정하지 못한다', hook:'완벽이 깨지는 순간 인물이 무너지는 낙차' },
    { n:'지배하고 싶은 욕구', d:'관계를 통제하려 한다', hook:'상대가 통제를 벗어날 때 드러나는 민낯' },
    { n:'상실을 미리 준비하는 습관', d:'행복을 믿지 못한다', hook:'행복한 장면에 이미 이별을 준비하는 쓸쓸함' }
  ];
  var PSY_EVENTS = [
    { n:'가장 믿었던 사람의 거짓말을 눈치챘지만, 모른 척해야 살아남는 순간', psy:'애착과 생존의 충돌', hook:'독자는 인물이 언제 폭발할지 기다린다' },
    { n:'사랑하는 사람을 지키려고 자기 신념을 배신해야 하는 선택', psy:'사랑과 자기 존엄', hook:'어느 쪽을 골라도 독자가 배신감을 느낀다' },
    { n:'칭찬해 주던 사람이 사실 나를 이용하고 있었다는 걸 알게 되는 순간', psy:'인정욕구의 배신', hook:'분노 대신 더 매달릴 때 독자가 아파진다' },
    { n:'미워하는 사람의 약점을 쥐었는데, 그를 망치면 나도 무너지는 상황', psy:'복수와 자기 파괴', hook:'정의인지 욕망인지 독자가 판단을 미루게 된다' },
    { n:'죽은 사람의 이름을 빌려 살아온 것이 들킬 위기', psy:'죄책감과 정체성', hook:'한 번의 실수로 모든 관계가 무너질 긴장' },
    { n:'가족을 구하려면 다른 사람을 희생시켜야 한다는 제안', psy:'사랑과 도덕의 저울', hook:'거절하길 바라면서도 이해하게 되는 장면' },
    { n:'오래 참은 분노가 하루아침에 터져 관계를 전부 태우는 밤', psy:'억압된 분노', hook:'예고된 폭발을 지켜보는 쾌감과 두려움' },
    { n:'나를 구해 준 사람이 사실 그 사건의 원인이었다는 사실', psy:'구원과 배신', hook:'구원자에 대한 애착이 분노로 바뀌는 순간' },
    { n:'아무 잘못도 없는데 스스로를 벌하려는 사람을 말려야 하는 자리', psy:'죄책감과 속죄', hook:'돕는 사람의 무력감이 독자의 몫이 된다' },
    { n:'완벽한 척하던 사람이 무대 위에서 처음으로 실수하는 순간', psy:'완벽주의의 붕괴', hook:'실수를 감추려 할수록 더 크게 드러난다' }
  ];
  var EVENT_IDEAS = {
    rom: ['전 연인이 같은 건물로 이사 온다', '계약서에 없던 조항이 생긴다', '가족이 결혼을 반대한다', '한 사람이 다른 이름으로 나타난다', '하룻밤의 약속이 3년 뒤에 청구된다'],
    mys: ['같은 죽음이 두 번 재현된다', '목격자가 말을 바꾼다', '봉인된 방이 열린다', '알리바이가 하나씩 무너진다', '편지가 죽은 사람의 필체로 온다'],
    fan: ['게이트가 예고 없이 열린다', '길드가 뒤에서 손을 바꾼다', '각성한 힘을 감당하지 못한다', '탑이 규칙을 바꾼다', '시스템이 이름을 지운다'],
    mur: ['문파의 비급이 사라진다', '사부가 제자로 돌아온다', '맹주가 사사건건 개입한다', '독이 든 술이 돌아간다', '객잔 손님이 모두 같은 얼굴이다'],
    day: ['가게가 하룻밤에 문을 닫는다', '오래된 편지가 배달된다', '가족이 예고 없이 찾아온다', '한 끼가 인생을 바꾼다', '이사 간 사람의 물건이 남아 있다']
  };
  function rnd(n) { return Math.floor(Math.random() * n); }
  function pick(a) { return a[rnd(a.length)]; }
  function famKey() {
    var f = genreFams();
    if (f.rom) return 'rom';
    if (f.mys) return 'mys';
    if (f.fan) return 'fan';
    if (f.mur) return 'mur';
    if (f.day) return 'day';
    return 'rom';
  }
  function oldEra() { return S.era && !isModernEra(); }
  function makeCharacter() {
    var female = Math.random() < 0.5;
    var sur = pick(SURNAMES);
    var given = oldEra() ? pick(female ? GIVEN_OLD_F : GIVEN_OLD_M) : pick(female ? GIVEN_F : GIVEN_M);
    var jobs = jobHints();
    var job = jobs.length ? pick(jobs) : pick(D.jobs);
    var p1 = pick(D.personalities);
    var p2 = pick(D.personalities.filter(function (x) { return x !== p1; }));
    var psy = pick(PSY_CHAR);
    return { name: sur + given, job: job, pers: [p1, p2], secret: pick(SECRETS), psy: psy, female: female };
  }
  function rollAll() {
    var fam = famKey();
    var chars = [], events = [];
    for (var i = 0; i < 3; i++) chars.push(makeCharacter());
    var pp = PSY_EVENTS.slice();
    for (var k = 0; k < 3; k++) {
      var pe = pp.splice(rnd(pp.length), 1)[0];
      events.push({ n: pe.n, why: pe.psy, hook: pe.hook });
    }
    var pool = (EVENT_IDEAS[fam] || EVENT_IDEAS.rom).slice();
    var ge = pool.splice(rnd(pool.length), 1)[0];
    var th = themeObj();
    events.push({ n: ge, why: th ? th.conflict : '주인공이 감당할 수 없는 요구', hook: '장르의 문법으로 한 번 더 흔든다' });
    S.rolled = { chars: chars, events: events };
    putStr('rolled', JSON.stringify(S.rolled));
    touch(); renderRolled();
  }
  function dropRolled(kind, idx) {
    if (!S.rolled) return;
    S.rolled[kind].splice(idx, 1);
    putStr('rolled', JSON.stringify(S.rolled));
    renderRolled();
  }
  function renderRolled() {
    var cb = $('#rollChars');
    if (!cb) return;
    cb.innerHTML = '';
    var head = el('div', 'roll-head');
    head.appendChild(el('span', 'roll-title', '🎲 즉석 창조 — 인물 후보'));
    var dice = el('button', 'roll-btn', S.rolled && S.rolled.chars.length ? '다시 창조' : '인물 창조');
    dice.type = 'button';
    dice.onclick = rollAll;
    head.appendChild(dice);
    cb.appendChild(head);
    if (!S.rolled || !S.rolled.chars.length) {
      cb.appendChild(el('p', 'hint', '장르·시대·작가·메시지에 맞춰 새 인물을 지어 드립니다.'));
      return;
    }
    var grid = el('div', 'roll-grid');
    S.rolled.chars.forEach(function (c, i) {
      var card = el('div', 'rollcard');
      var nm = el('div', 'rc-name', c.name);
      var x = el('button', 'rc-x', '×');
      x.type = 'button';
      x.onclick = function () { dropRolled('chars', i); };
      nm.appendChild(x);
      card.appendChild(nm);
      card.appendChild(el('p', 'rc-job', c.job));
      var pc = el('div', 'chips small');
      c.pers.forEach(function (p) { pc.appendChild(chip(p, true)); });
      card.appendChild(pc);
      card.appendChild(el('p', 'rc-psy', '심리 — ' + c.psy.n + ' (' + c.psy.d + ')'));
      card.appendChild(el('p', 'rc-secret', '숨은 결핍 — ' + c.secret));
      card.appendChild(el('p', 'rc-hook', '몰입 포인트 — ' + c.psy.hook));
      var add = el('button', 'rc-add', '＋ 인물 카드에 담기');
      add.type = 'button';
      add.onclick = function () {
        addCastMember(c.name, c.job, '주변인물', c.pers, c.secret, c.psy);
        dropRolled('chars', i);
        renderRolled();
        var t = document.getElementById('toast');
        if (t) { t.textContent = c.name + ' 카드를 담았어요'; t.classList.add('on'); clearTimeout(window.__toastT); window.__toastT = setTimeout(function () { t.classList.remove('on'); }, 1600); }
      };
      card.appendChild(add);
      grid.appendChild(card);
    });
    cb.appendChild(grid);

    var eb = $('#rollEvents');
    if (!eb) return;
    eb.innerHTML = '';
    var eh = el('div', 'roll-head');
    eh.appendChild(el('span', 'roll-title', '🎲 즉석 창조 — 사건 후보'));
    var d2 = el('button', 'roll-btn', '사건 창조');
    d2.type = 'button';
    d2.onclick = rollAll;
    eh.appendChild(d2);
    eb.appendChild(eh);
    var egrid = el('div', 'roll-grid');
    (S.rolled.events || []).forEach(function (e, i) {
      var card = el('div', 'rollcard');
      var nm = el('div', 'rc-name', e.n);
      var x = el('button', 'rc-x', '×');
      x.type = 'button';
      x.onclick = function () { dropRolled('events', i); };
      nm.appendChild(x);
      card.appendChild(nm);
      card.appendChild(el('p', 'rc-secret', '갈등 — ' + e.why));
      var add = el('button', 'rc-add', '＋ 사건에 담기');
      add.type = 'button';
      add.onclick = function () {
        if (S.customEvents.indexOf(e.n) < 0) { S.customEvents.push(e.n); putArr('customEvents', S.customEvents); }
        if (S.events.indexOf(e.n) < 0) { S.events.push(e.n); putArr('events', S.events); }
        touch(); renderWhat(); renderResult(); dropRolled('events', i); renderRolled();
      };
      card.appendChild(add);
      egrid.appendChild(card);
    });
    eb.appendChild(egrid);
  }

  /* ══════════ 조합 엔진 ══════════ */
  var GOAL = {
    '살인': '죽은 사람의 이름을 되찾', '사랑': '그 사람 곁에 남', '이별·헤어짐': '끝난 마음을 정리하',
    '괴물 출현': '마을을 지키', '응급 수술': '환자를 살리', '계약 결혼': '집과 돈을 지키',
    '회귀': '잃은 것을 되찾', '빙의': '정해진 죽음을 피하', '배신·음모': '배신의 값을 치르게 하',
    '실종': '사라진 사람을 찾', '재벌 암투': '가문의 판을 뒤집', '비밀 폭로': '숨긴 진실을 알리',
    '시간 제한 미션': '시간 안에 끝내', '복수': '잃은 것을 되갚', '왕위 계승': '왕좌를 지키',
    '문파 재건': '문파를 다시 일으키', '게이트 붕괴': '도시를 지키', '연쇄살인': '다음 희생자를 막',
    '미제사건 재수사': '묻힌 사건을 밝히', '역사 개변': '정해진 역사를 뒤집',
    '창업·투자 대박': '빚을 갚고 자리 잡', '요리 대결': '한 접시로 증명하', '연예계 데뷔': '이름을 알리',
    '육아': '아이를 지키', '재회': '놓친 인연을 붙잡', '정체 은닉': '정체를 지키',
    '신점·각성': '이 힘의 값을 알', '이혼·재혼': '새로 서', '탑 등반': '탑을 멈추', '전쟁': '전쟁을 끝내',
    '입시·진로': '원하는 길로 가', '오디션·경연': '무대에 서'
  };

  function isModernEra() { return !S.era || /현대|2000|1990|1980|1970|1950|근미래|22세기/.test(S.era); }
  function placeOne(p) { return p.real ? p.name + ' ' + p.short : p.name; }
  function placeP() {
    var list = S.places.map(findPlace).filter(function (x) { return !!x; });
    if (list.length >= 2) return j(placeOne(list[0]), '과와') + ' ' + placeOne(list[1]);
    if (list.length === 1) return placeOne(list[0]);
    if (S.placeCustom) return S.placeCustom;
    return '낯선 동네';
  }
  function seasonP() { return S.seasons.length ? (D.seasonWords[S.seasons[0]] || '') : ''; }
  function momentP() { return S.moments.length ? (D.momentWords[S.moments[0]] || '') : ''; }
  function sceneP() {
    var parts = [];
    var s = seasonP() || momentP();
    if (s) parts.push(s);
    if (S.era && !isModernEra()) {
      var ew = D.eraWords[S.era] || S.era;
      if (placeP().indexOf(ew) < 0) parts.push(ew + '의');
    }
    parts.push(placeP());
    return parts.join(' ');
  }
  function eventName() { return S.events[0] || '낯선 사건'; }
  function secondEvent() { return S.events[1] || ''; }
  function actOf(n) {
    var e = D.events.filter(function (x) { return x.n === n; })[0];
    if (e) return e.act;
    if (!n) return '하루를 버티';
    return j(n, '을를') + ' 겪으며 버티';
  }
  function goalP() { return (GOAL[eventName()] || '살아남') + '기 위해'; }
  function twistObj() {
    var n = S.twists.filter(function (x) { return x !== '반전 없음'; })[0];
    if (!n) return null;
    return D.twists.filter(function (t) { return t.n === n; })[0] || null;
  }
  function twistFact() { var t = twistObj(); return t ? t.fact : ''; }
  function twistShort() { var t = twistObj(); return t ? t.short : ''; }
  function twistNoun() { var t = twistObj(); return t ? t.n : ''; }
  function toneTail() { var t = D.tones.filter(function (x) { return x.n === S.tones[0]; })[0]; return t ? t.tail : '마지막 화까지 사람이 남는다'; }
  function voiceObj(c) {
    if (!c || !c.voice) return null;
    return D.voices.filter(function (v) { return v.n === c.voice; })[0] || null;
  }
  function voiceTail(c) {
    var v = voiceObj(c);
    if (v) return v.line;
    if (c && c.voice) return c.voice + ' 말투를 끝까지 놓지 않는다';
    return '';
  }
  function voicePlain(c) {
    var v = voiceObj(c);
    if (v) return '“' + v.n + '” — ' + v.line + '.';
    if (c && c.voice) return '“' + c.voice + '” — ' + c.voice + ' 말투를 쓴다.';
    return '';
  }
  function voiceSentence() {
    var out = [];
    [prot(), partner()].forEach(function (c) {
      if (!c) return;
      var t = voiceTail(c);
      if (t) out.push(j(nameOf(c), '은는') + ' ' + t);
    });
    return out.join('. ') + (out.length ? '.' : '');
  }
  function lossOf() {
    var list = S.events;
    var pick = null;
    ['이별·헤어짐', '배신·음모', '실종', '살인', '회귀', '빙의', '계약 결혼', '복수'].forEach(function (n) {
      if (!pick && list.indexOf(n) >= 0) pick = n;
    });
    var e = D.events.filter(function (x) { return x.n === (pick || eventName()); })[0];
    return e ? e.loss : '이름 없는 사건 하나가 삶을 덮쳤다';
  }
  function genreFams() {
    var f = {};
    S.genres.forEach(function (g) {
      D.genres.forEach(function (grp) { if (grp.items.indexOf(g) >= 0) f[grp.fam] = (f[grp.fam] || 0) + 1; });
    });
    return f;
  }
  function familyFor(kind) {
    var has = function (n) { return S.events.indexOf(n) >= 0; };
    var fams = {};
    S.genres.forEach(function (g) {
      D.genres.forEach(function (grp) { if (grp.items.indexOf(g) >= 0) fams[grp.fam] = (fams[grp.fam] || 0) + 1; });
    });
    if (kind === 'mystery') return 'E';
    if (kind === 'emotion') return 'F';
    if (kind === 'twist') {
      if (has('빙의')) return 'B';
      if (has('회귀') || has('복수')) return 'A';
      if (fams.rom) return 'C';
      if (fams.mys) return 'E';
      if (S.genres.indexOf('청소년 성장물') >= 0 || S.genres.indexOf('스포츠 성장') >= 0) return 'D';
      if (fams.day) return 'F';
      return 'D';
    }
    // plan1
    if (has('회귀') || has('복수')) return 'A';
    if (fams.rom) return 'C';
    if (fams.fan || fams.mur || has('게이트 붕괴') || has('탑 등반') || has('문파 재건') || has('창업·투자 대박')) return 'D';
    if (S.genres.indexOf('청소년 성장물') >= 0 || S.genres.indexOf('스포츠 성장') >= 0) return 'D';
    if (fams.day) return 'F';
    return 'C';
  }
  function fillBeat(str, c) {
    var who = nameOf(c);
    var out = String(str)
      .replace(/\{place\}/g, placeP())
      .replace(/\{whoSubj\}/g, j(who, '은는'))
      .replace(/\{whoObj\}/g, j(who, '을를'))
      .replace(/\{who\}/g, who)
      .replace(/\{placeDir\}/g, j(placeP(), '으로로'))
      .replace(/\{twist\}/g, twistFact())
      .replace(/\{toneTail\}/g, toneTail());
    out = out.replace(/\.\s*\./g, '.').replace(/\s+\./g, '.').replace(/\s{2,}/g, ' ').trim();
    if (out && !/[.!?…]$/.test(out)) out += '.';
    return out;
  }
  function beatsFor(fam) {
    var b = D.beats[fam] || D.beats.C;
    var c = prot();
    return { name: b.name, lines: b.lines.map(function (l) { return fillBeat(l, c); }) };
  }

  function buildPlans() {
    var c = prot();
    var who = nameOf(c);
    var whoS = j(who, '이가');
    var place = placeP();
    var scene = sceneP();
    var act = actOf(eventName());
    var act2 = secondEvent() ? actOf(secondEvent()) : '';
    var twF = twistFact();
    var plan1Fam = familyFor('plan1');
    var plan2Fam = 'E';
    var plan3Fam = familyFor('twist');
    var plan4Fam = 'F';

    var goalStem = GOAL[eventName()] || '살아남';
    var dup = act.indexOf(goalStem.slice(0, 3)) >= 0 || goalStem.indexOf(act.slice(0, 3)) >= 0;
    var mid = dup ? act : goalStem + '기 위해 ' + act;
    var p1 = scene + '에서 ' + whoS + ' ' + mid + '는데, '
      + (twF ? twF : (act2 ? act2 + '다가 판이 뒤집힌다' : '판은 생각보다 크게 짜여 있었다')) + '.';

    var pObj = currentPlace();
    var clue = pObj && pObj.ideas && pObj.ideas[0] ? pObj.ideas[0] : '그날의 기록';
    var rule = pObj && pObj.rule ? pObj.rule : '이곳에서 밤에 이름을 부르면 대답이 온다. 대답한 쪽은 돌아오지 못한다.';
    var p2 = place + '에서 ' + j(eventName(), '이가') + ' 시작된다. ' + j(who, '은는') + ' ' + j(clue, '을를')
      + ' 쫓는데, 이곳의 규칙은 하나다. ' + rule + (twistShort() ? ' 그리고 ' + twistShort() + '.' : '');

    var p3 = j(act, '면') + ' 끝이라고 믿었던 ' + who + '. 그러나 '
      + (twF || '그 판은 처음부터 누군가의 것이었다') + '. 그날부터 ' + scene + '의 판이 통째로 뒤집힌다.';

    var p4 = lossOf() + '. ' + j(who, '은는') + ' ' + j(scene, '으로로') + ' 향한다. 하루 한 끼와 짧은 산책이 사람을 조금씩 되돌려 놓는데, '
      + j(twistNoun() || '지난 일', '이가') + ' 다시 문을 두드린다.';

    var vs = voiceSentence();
    var motiveLine = S.motive.trim() ? '이유는 단 하나, ' + S.motive.trim() + '.' : '';

    var au = authorObj();
    var closeLine = au ? au.close[endIndex()] : (D.narrClose[narrKey()] || D.narrClose.webnovel)[endIndex()];
    return [
      { no: 1, tag: (genreFams().rom ? '정통 사이다 · 로맨스' : '정통 사이다 · 성장'), note: '목표 → 행동 → 장애. 가장 안전하게 읽히는 기본형.', text: p1, fam: plan1Fam, voice: vs, motive: motiveLine, close: closeLine },
      { no: 2, tag: '미스터리 · 긴장', note: '장소의 규칙과 단서 하나로 끌고 가는 형태.', text: p2, fam: plan2Fam, voice: vs, motive: '', close: closeLine },
      { no: 3, tag: '반전 강조', note: '믿음이 깨지는 순간을 전면에 세운 형태.', text: p3, fam: plan3Fam, voice: vs, motive: motiveLine, close: closeLine },
      { no: 4, tag: '감성 · 여운', note: '상처와 회복, 사람 냄새로 가는 형태.', text: p4, fam: plan4Fam, voice: vs, motive: '', close: closeLine }
    ];
  }

  function titleIdeas() {
    var ev = eventName();
    var c = prot();
    var nm = (c && c.name || '').trim();
    var job = (c && c.job || '').trim();
    var tw = twistNoun();
    var out = [placeP() + '의 ' + ev];
    if (nm) out.push(nm + ', ' + j(ev, '을를') + ' 시작하다');
    if (tw) out.push(ev + ' 뒤에 찾아온 ' + tw);
    else out.push(j('끝난 마음', '을를') + ' 견디는 ' + (job || '사람'));
    return out;
  }

  /* ══════════ 결과 ══════════ */
  function renderResult() {
    var plans = buildPlans();
    var list = $('#planList'); list.innerHTML = '';
    plans.forEach(function (p, i) {
      list.appendChild(planCard(p, i));
    });
    $('#planNote').textContent = S.dirty ? '' : '처음 열면 예시 설정으로 만든 안이 보여요. 마음에 안 드는 건 ✕로 빼고 내 설정으로 바꾸면 됩니다.';

    var setup = $('#setupLine');
    setup.innerHTML = '';
    var bits = [];
    if (S.genres.length) bits.push(S.genres.join('+'));
    if (S.era) bits.push(S.era);
    if (S.places.length) bits.push(placeP());
    else if (S.placeCustom) bits.push(S.placeCustom);
    if (S.chars.length) bits.push('인물 ' + S.chars.length + '명');
    if (S.events.length) bits.push(S.events.slice(0, 3).join('·'));
    if (twistNoun()) bits.push(twistNoun());
    if (S.tones.length) bits.push(S.tones.join('+'));
    setup.textContent = bits.join('  ›  ');
    renderSummary();

    renderIngredients(plans);
    renderTitles();
    renderScene();
    renderLastHints();

    var f = $('#fmtLine');
    var fbits = [];
    if (S.pov) fbits.push(S.pov);
    if (S.len) fbits.push(S.len);
    if (S.epLen) fbits.push(S.epLen);
    if (S.ending) fbits.push(S.ending);
    f.textContent = fbits.length ? fbits.join(' · ') : '시점·화수·엔딩은 [어떻게 & 왜]에서 고를 수 있어요.';
    var l = D.lengths.filter(function (x) { return x.n === S.len; })[0];
    $('#densityLine').textContent = l ? l.density : '';

    var tline = $('#themeLine');
    if (tline) {
      var tobj = themeObj();
      tline.textContent = tobj ? '주제 — ' + tobj.line + ' (갈등 축: ' + tobj.conflict + ')' : '';
    }
    $('#motivLine').textContent = S.motive.trim() ? '왜 — ' + S.motive.trim() : '왜 — 주인공이 그 일을 벌이는 이유를 한 줄 적어 두면 1화 대사가 달라집니다.';
    renderScaleBlock();
    updateDock();
  }

  function dropItem(kind, value) {
    switch (kind) {
      case 'genre': toggle(S.genres, value); putArr('genres', S.genres); touch(); renderGenres(); break;
      case 'era': S.era = ''; putStr('era', ''); touch(); renderWhen(); break;
      case 'place': { var p = findPlace(value); if (p) { pickPlace(p.id); return; } break; }
      case 'char': removeChar(value); return;
      case 'event': toggle(S.events, value); putArr('events', S.events); touch(); renderWhat(); break;
      case 'twist': toggle(S.twists, value); putArr('twists', S.twists); touch(); renderHow(); break;
      case 'tone': toggle(S.tones, value); putArr('tones', S.tones); touch(); renderHow(); break;
      case 'narr': S.narr = 'webnovel'; putStr('narr', S.narr); touch(); renderNarr(); break;
      case 'end': S.end = 'p'; putStr('end', S.end); touch(); renderNarr(); break;
      case 'pov': S.pov = ''; putStr('pov', ''); touch(); renderNarr(); break;
      case 'author': S.author = ''; putStr('author', ''); touch(); renderNarr(); break;
      case 'mood': S.endMood = ''; putStr('endMood', ''); touch(); renderHow(); break;
      case 'theme': S.theme = ''; putStr('theme', ''); touch(); renderHow(); break;
      case 'scale': S.len = ''; putStr('len', ''); touch(); renderNarr(); break;
    }
    renderResult();
  }
  function clearSelections() {
    S.genres = []; S.era = ''; S.eraCustom = ''; S.seasons = []; S.moments = [];
    S.places = []; S.placeCustom = ''; S.events = []; S.twists = []; S.tones = [];
    S.pov = ''; S.motive = ''; S.endMood = ''; S.theme = ''; S.len = ''; S.author = '';
    putArr('genres', S.genres); putStr('era', S.era); putStr('eraCustom', '');
    putArr('seasons', S.seasons); putArr('moments', S.moments);
    putArr('places', S.places); putStr('placeCustom', '');
    putArr('events', S.events); putArr('twists', S.twists); putArr('tones', S.tones);
    putStr('pov', S.pov); putStr('motive', S.motive); putStr('endMood', ''); putStr('theme', '');
    putStr('len', ''); putStr('author', ''); putStr('narr', S.narr); putStr('end', S.end);
    touch(); renderAll();
  }

  function renderSummary() {
    var box = $('#selSummary');
    if (!box) return;
    box.innerHTML = '';
    var items = [];
    S.genres.forEach(function (g) { items.push([g, 'genre', g]); });
    if (S.era) items.push([S.era.replace(/\(.*\)/, ''), 'era', S.era]);
    if (S.places.length) items.push([placeP(), 'place', S.places[0]]);
    S.chars.forEach(function (c) { items.push([nameOf(c), 'char', c.id]); });
    S.events.slice(0, 3).forEach(function (e) { items.push([e, 'event']); });
    if (twistNoun()) items.push([twistNoun(), 'twist']);
    S.tones.forEach(function (t) { items.push([t, 'tone']); });
    if (S.narr) items.push([narrLabel().replace(/^\S+ /, ''), 'narr']);
    if (S.end) items.push([endLabel(), 'end']);
    if (S.pov) items.push([S.pov, 'pov']);
    var au = authorObj(); if (au) items.push([au.name, 'author']);
    if (moodObj()) items.push([moodObj().n.replace(/^\S+ /, ''), 'mood']);
    if (themeObj()) items.push([themeObj().n.replace(/^\S+ /, ''), 'theme']);
    if (S.len) items.push([S.len, 'scale']);
    if (!items.length) {
      box.appendChild(el('span', 'sel-empty', '아직 고른 재료가 없어요'));
      return;
    }
    items.forEach(function (it) {
      var b = el('span', 'selchip ' + it[1]);
      b.appendChild(document.createTextNode(it[0]));
      var x = el('button', 'selx', '×');
      x.type = 'button';
      x.setAttribute('aria-label', it[0] + ' 빼기');
      x.onclick = function () { dropItem(it[1], it[2] === undefined ? it[0] : it[2]); };
      b.appendChild(x);
      box.appendChild(b);
    });
    var clr = el('button', 'selclear', '전체 비우기');
    clr.type = 'button';
    clr.onclick = clearSelections;
    box.appendChild(clr);
  }

  function renderScaleBlock() {
    var line = $('#scaleLine');
    var arc = $('#arcList');
    if (!line || !arc) return;
    var sl = D.lengths.filter(function (x) { return x.n === S.len; })[0];
    line.textContent = sl ? sl.plan : '분량 미선택 — 단편·중편·장편·대하 중에서 고르면 구성이 함께 제안됩니다.';
    arc.innerHTML = '';
    if (sl && sl.n.indexOf('대하') >= 0) {
      var c = prot();
      var who = nameOf(c);
      var pl = placeP();
      var rows = [
        ['1부 · 창세', pl + '에서 ' + who + '의 세계가 세워진다. 인물과 땅, 규칙을 먼저 보여준다.'],
        ['2부 · 확장', '관계와 세력이 넓어진다. 주인공이 처음으로 이기고, 그 대가를 본다.'],
        ['3부 · 붕괴', '가장 믿던 것이 무너진다. ' + (twistFact() || '오래 숨긴 진실이 드러난다.')],
        ['4부 · 유산', '다음 세대가 그 선택의 결과를 산다. ' + (toneTail() ? toneTail() + '.' : '')]
      ];
      rows.forEach(function (r) {
        var li = el('li');
        li.appendChild(el('b', null, r[0]));
        li.appendChild(document.createTextNode(r[1]));
        arc.appendChild(li);
      });
    } else if (sl && sl.n.indexOf('단편') >= 0) {
      var li2 = el('li');
      li2.appendChild(el('b', null, '한 사건'));
      li2.appendChild(document.createTextNode('핵심 갈등 하나만 남기고, 인물과 사건을 최소로 줄입니다. 첫 문단에서 갈등이 보여야 합니다.'));
      arc.appendChild(li2);
    }
  }

  function renderLastHints() {
    var lh = $('#lastHints');
    if (!lh) return;
    lh.innerHTML = '';
    var mo = moodObj();
    if (!mo) return;
    lh.appendChild(el('h3', 'mini', '마지막 장면 힌트 — ' + mo.n));
    var pre = ['주인공이 문을 나서며 — ', '규칙이 끝난 뒤 — ', '반전이 지나간 자리에서 — ', '작은 방 안에서 — '];
    var ol = el('ol', 'arcs');
    pre.forEach(function (p) {
      var li = el('li');
      li.appendChild(el('b', null, '끝'));
      li.appendChild(document.createTextNode(p + mo.line));
      ol.appendChild(li);
    });
    lh.appendChild(ol);
  }

  function renderScene() {
    var box = $('#sceneCard');
    if (!box) return;
    box.innerHTML = '';
    var head = el('div', 'scene-head');
    head.appendChild(el('h3', null, '첫 장면 맛보기'));
    var badges = el('div', 'scene-badges');
    badges.appendChild(el('span', 'sb', narrLabel()));
    badges.appendChild(el('span', 'sb', endLabel()));
    badges.appendChild(el('span', 'sb', S.pov || '시점 자유'));
    head.appendChild(badges);
    box.appendChild(head);
    var body = el('div', 'scene-body');
    sceneLines().forEach(function (t) { body.appendChild(el('p', null, t)); });
    box.appendChild(body);
    box.appendChild(el('p', 'hint', '문체·어미·시점을 바꾸면 이 문장이 바로 달라집니다.'));
  }

  function planCard(p, i) {
    var card = el('article', 'plan' + (S.plan === i ? ' sel' : ''));
    var head = el('div', 'plan-head');
    head.appendChild(el('span', 'tab', (i + 1) + '안'));
    var hw = el('div', 'plan-hw');
    hw.appendChild(el('h3', null, p.tag));
    hw.appendChild(el('p', 'plan-sub', p.note));
    head.appendChild(hw);
    var pick = el('button', 'pick', S.plan === i ? '✓ 고름' : '이 안');
    pick.type = 'button';
    pick.onclick = function () { S.plan = i; putStr('plan', String(i)); renderResult(); };
    head.appendChild(pick);
    card.appendChild(head);

    var log = el('p', 'logline', p.text);
    card.appendChild(log);
    if (p.close) card.appendChild(el('p', 'logline-close', p.close));

    var th = themeObj();
    if (th) card.appendChild(el('p', 'plan-theme', '주제 — ' + th.line));
    var pc0 = prot();
    if (pc0 && pc0.psy) card.appendChild(el('p', 'plan-psy', '인물의 심리 — ' + pc0.psy.n + ' · ' + pc0.psy.hook));
    var ref = el('div', 'plan-reflect');
    ref.appendChild(el('span', 'pr-label', '반영'));
    var refChips = [];
    if (twistNoun()) refChips.push([twistNoun(), 'twist', S.twists[0]]);
    S.tones.forEach(function (t) { refChips.push([t, 'tone', t]); });
    var au = authorObj(); if (au) refChips.push([au.name, 'author', '']);
    if (moodObj()) refChips.push([moodObj().n.replace(/^\S+ /, ''), 'mood', '']);
    if (themeObj()) refChips.push([themeObj().n.replace(/^\S+ /, ''), 'theme', '']);
    refChips.forEach(function (rc) {
      var b = el('span', 'refchip');
      b.appendChild(document.createTextNode(rc[0]));
      var x = el('button', 'selx', '×');
      x.type = 'button';
      x.onclick = function () { dropItem(rc[1], rc[2]); };
      b.appendChild(x);
      ref.appendChild(b);
    });
    card.appendChild(ref);
    if (p.motive) card.appendChild(el('p', 'plan-motive', p.motive));
    if (p.voice) card.appendChild(el('p', 'voiceline', p.voice));

    var b = beatsFor(p.fam);
    var toggleBtn = el('button', 'beats-toggle', (i === S.plan ? '기승전결 접기' : '기승전결 · ' + b.name + ' 보기'));
    toggleBtn.type = 'button';
    var ol = el('ol', 'beats');
    if (i === S.plan) ol.classList.add('open');
    var names = ['기', '승', '전', '결'];
    b.lines.forEach(function (line, k) {
      var li = el('li');
      li.appendChild(el('b', null, names[k]));
      li.appendChild(document.createTextNode(line));
      ol.appendChild(li);
    });
    toggleBtn.onclick = function () {
      var open = ol.classList.toggle('open');
      toggleBtn.textContent = open ? '기승전결 접기' : '기승전결 · ' + b.name + ' 보기';
    };
    card.appendChild(toggleBtn);
    card.appendChild(ol);
    return card;
  }

  function renderIngredients(plans) {
    var box = $('#ingredients');
    box.innerHTML = '';
    var add = function (label, onDrop) {
      var b = el('button', 'ing');
      b.type = 'button';
      b.appendChild(document.createTextNode(label));
      var x = el('i', null, '✕');
      b.appendChild(x);
      b.onclick = onDrop;
      box.appendChild(b);
    };
    S.genres.forEach(function (g) {
      add(g, function () { toggle(S.genres, g); putArr('genres', S.genres); touch(); renderGenres(); renderResult(); });
    });
    if (S.era) add(S.era, function () { S.era = ''; putStr('era', ''); touch(); renderWhen(); renderResult(); });
    if (S.eraCustom) add(S.eraCustom, function () { S.eraCustom = ''; putStr('eraCustom', ''); touch(); renderWhen(); renderResult(); });
    S.seasons.forEach(function (s) { add(s, function () { toggle(S.seasons, s); putArr('seasons', S.seasons); touch(); renderWhen(); renderResult(); }); });
    S.moments.forEach(function (s) { add(s, function () { toggle(S.moments, s); putArr('moments', S.moments); touch(); renderWhen(); renderResult(); }); });
    S.places.forEach(function (id) {
      var p = findPlace(id);
      if (p) add(p.name, function () { pickPlace(id); });
    });
    if (S.placeCustom) add(S.placeCustom, function () { S.placeCustom = ''; putStr('placeCustom', ''); touch(); renderWhere(); renderResult(); });
    S.chars.forEach(function (c) {
      add(nameOf(c), function () { removeChar(c.id); });
    });
    S.events.forEach(function (e) {
      add(e, function () { toggle(S.events, e); putArr('events', S.events); touch(); renderWhat(); renderResult(); });
    });
    S.twists.forEach(function (t) {
      add(t, function () { toggle(S.twists, t); putArr('twists', S.twists); touch(); renderHow(); renderResult(); });
    });
    S.tones.forEach(function (t) {
      add(t, function () { toggle(S.tones, t); putArr('tones', S.tones); touch(); renderHow(); renderResult(); });
    });

    var extra = el('div', 'ing-add');
    var addC = el('button', 'chip add', '+ 인물');
    addC.type = 'button';
    addC.onclick = function () { addChar(); };
    var addE = el('button', 'chip add', '+ 사건');
    addE.type = 'button';
    addE.onclick = function () {
      document.getElementById('s-what').scrollIntoView({ behavior: 'smooth', block: 'start' });
      var inp = document.querySelector('#eventBox .customrow input');
      var addBtnEl = document.querySelector('#eventBox .chip.add');
      if (addBtnEl) addBtnEl.click();
      setTimeout(function () {
        var i2 = document.querySelector('#eventBox .customrow input');
        if (i2) i2.focus();
      }, 80);
    };
    extra.appendChild(addC); extra.appendChild(addE);
    var re = el('button', 'chip add', '🔄 다시 뽑기');
    re.type = 'button';
    re.onclick = function () {
      renderResult();
      var t = document.getElementById('toast');
      if (t) { t.textContent = '지금 재료로 다시 조합했어요'; t.classList.add('on'); clearTimeout(window.__toastT); window.__toastT = setTimeout(function () { t.classList.remove('on'); }, 1600); }
    };
    extra.appendChild(re);
    box.appendChild(extra);
  }

  function renderTitles() {
    var box = $('#titles'); box.innerHTML = '';
    titleIdeas().forEach(function (t) {
      var b = el('button', 'titlechip', t);
      b.type = 'button';
      b.title = '눌러서 저장할 제목으로';
      b.onclick = function () {
        var inp = $('#saveTitle');
        if (inp) { inp.value = t; inp.focus(); }
      };
      box.appendChild(b);
    });
  }

  /* ══════════ 작품 노트 ══════════ */
  function snapshot() {
    return {
      genres: S.genres, era: S.era, eraCustom: S.eraCustom, seasons: S.seasons, moments: S.moments,
      places: S.places, placeCustom: S.placeCustom, chars: S.chars, events: S.events, customEvents: S.customEvents,
      twists: S.twists, tones: S.tones, pov: S.pov, len: S.len, epLen: S.epLen, ending: S.ending,
      motive: S.motive, plan: S.plan
    };
  }
  function saveWork() {
    var titleIn = $('#saveTitle');
    var title = (titleIn.value || '').trim() || titleIdeas()[0];
    var id = String(Date.now());
    var data = snapshot();
    data.title = title;
    data.at = new Date().toISOString();
    putStr('work.' + id, JSON.stringify(data));
    S.works = getArr('works') || [];
    S.works.unshift(id);
    putArr('works', S.works);
    renderNotes();
    var btn = $('#saveWorkBtn');
    btn.textContent = '저장됨 ✓';
    setTimeout(function () { btn.textContent = '이 설정 저장'; }, 1800);
  }
  function loadWork(id) {
    var raw = getStr('work.' + id, '');
    if (!raw) return;
    var d;
    try { d = JSON.parse(raw); } catch (e) { return; }
    S.genres = d.genres || []; putArr('genres', S.genres);
    S.era = d.era || ''; putStr('era', S.era);
    S.eraCustom = d.eraCustom || ''; putStr('eraCustom', S.eraCustom);
    S.seasons = d.seasons || []; putArr('seasons', S.seasons);
    S.moments = d.moments || []; putArr('moments', S.moments);
    S.places = d.places || []; putArr('places', S.places);
    S.placeCustom = d.placeCustom || ''; putStr('placeCustom', S.placeCustom);
    S.chars = (d.chars || []).map(function (c) { return { id: String(c.id), role: c.role || '주변인물', name: c.name || '', pers: c.pers || [], job: c.job || '', voice: c.voice || '', note: c.note || '', psy: c.psy || null }; });
    putArr('chars', S.chars.map(function (c) { return c.id; }));
    saveAllChars();
    S.events = d.events || []; putArr('events', S.events);
    S.customEvents = d.customEvents || []; putArr('customEvents', S.customEvents);
    S.twists = d.twists || []; putArr('twists', S.twists);
    S.tones = d.tones || []; putArr('tones', S.tones);
    S.pov = d.pov || ''; putStr('pov', S.pov);
    S.len = d.len || ''; putStr('len', S.len);
    S.epLen = d.epLen || ''; putStr('epLen', S.epLen);
    S.ending = d.ending || ''; putStr('ending', S.ending);
    S.motive = d.motive || ''; putStr('motive', S.motive);
    S.plan = typeof d.plan === 'number' ? d.plan : 0; putStr('plan', String(S.plan));
    S.dirty = true;
    renderAll();
    $('#saveTitle').value = d.title || '';
    document.getElementById('s-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function deleteWork(id) {
    del('work.' + id);
    S.works = (getArr('works') || []).filter(function (x) { return String(x) !== String(id); });
    putArr('works', S.works);
    renderNotes();
  }
  function renderNotes() {
    var box = $('#noteList'); box.innerHTML = '';
    S.works = getArr('works') || [];
    if (!S.works.length) {
      box.appendChild(el('p', 'hint', '아직 저장한 작품이 없어요. 마음에 드는 안이 나오면 [이 설정 저장]을 눌러 두세요.'));
      return;
    }
    S.works.forEach(function (id) {
      var raw = getStr('work.' + id, '');
      if (!raw) return;
      var d;
      try { d = JSON.parse(raw); } catch (e) { return; }
      var row = el('div', 'note');
      var info = el('div', 'note-info');
      info.appendChild(el('strong', null, d.title || '제목 없음'));
      var meta = [];
      if (d.genres && d.genres.length) meta.push(d.genres[0]);
      if (d.events && d.events.length) meta.push(d.events[0]);
      if (d.at) {
        var dt = new Date(d.at);
        meta.push((dt.getMonth() + 1) + '/' + dt.getDate());
      }
      info.appendChild(el('span', 'note-meta', meta.join(' · ')));
      row.appendChild(info);
      var load = el('button', 'note-btn', '불러오기');
      load.type = 'button';
      load.onclick = function () { loadWork(id); };
      var rm = el('button', 'note-btn danger', '✕');
      rm.type = 'button';
      rm.title = '이 노트 지우기';
      rm.onclick = function () {
        if (rm.dataset.arm === '1') { deleteWork(id); return; }
        rm.dataset.arm = '1'; rm.textContent = '지우기?';
        setTimeout(function () { rm.dataset.arm = ''; rm.textContent = '✕'; }, 6000);
      };
      row.appendChild(load); row.appendChild(rm);
      box.appendChild(row);
    });
  }

  /* ══════════ 처음 화면 ══════════ */
  function renderAll() {
    renderGenres(); renderWhen(); renderWhere(); renderWho(); renderWhat(); renderHow(); renderNarr(); renderResult(); renderNotes();
    updateDock();
  }
  function updateDock() {
    var n = 0;
    if (S.genres.length) n++;
    if (S.era || S.eraCustom) n++;
    if (S.places.length || S.placeCustom) n++;
    if (S.chars.length) n++;
    if (S.events.length) n++;
    if (S.twists.length) n++;
    if (S.tones.length) n++;
    $('#dockCount').textContent = n + '칸 채움';
  }

  /* 전체 저장 (아찌에게 보내기 직전) */
  window.__wnSaveAll = function () {
    putArr('genres', S.genres); putStr('era', S.era); putStr('eraCustom', S.eraCustom);
    putArr('seasons', S.seasons); putArr('moments', S.moments);
    putArr('places', S.places); putStr('placeCustom', S.placeCustom);
    putArr('chars', S.chars.map(function (c) { return c.id; }));
    S.chars.forEach(saveChar);
    putArr('events', S.events); putArr('customEvents', S.customEvents);
    putArr('twists', S.twists); putArr('tones', S.tones);
    putStr('pov', S.pov); putStr('len', S.len); putStr('epLen', S.epLen);
    putStr('ending', S.ending); putStr('motive', S.motive);
    putArr('voiceDict', S.voiceDict); putStr('plan', String(S.plan));
  };

  function addCastMember(name, job, role, pers, note, psy) {
    var max = 0;
    S.chars.forEach(function (c) { max = Math.max(max, parseInt(c.id, 10) || 0); });
    var c = { id: String(max + 1), role: role || '조력자', name: name || '', pers: pers || [], job: job || '', voice: '', note: note || '', psy: psy || null };
    S.chars.push(c);
    saveAllChars(); touch(); renderWho(); renderResult();
  }

  window.WNAPI = {
    S: S, D: D, j: j, el: el, chip: chip, chipsRow: chipsRow,
    nameOf: nameOf, prot: prot, partner: partner, addChar: addChar,
    placeP: placeP, sceneP: sceneP, currentPlace: currentPlace, eventName: eventName,
    twistShort: twistShort, lossOf: lossOf, seasonP: seasonP, momentP: momentP,
    pred: pred, fillScene: fillScene, sceneLines: sceneLines, narrKey: narrKey, endIndex: endIndex,
    authorObj: authorObj, moodObj: moodObj, themeObj: themeObj, addCastMember: addCastMember, renderNarr: renderNarr,
    putStr: putStr, putArr: putArr, getStr: getStr, getArr: getArr, touch: touch,
    renderResult: renderResult, renderAll: renderAll, findPlace: findPlace, renderSummary: renderSummary, rollAll: rollAll, renderRolled: renderRolled,
    talk: function (msg) {
      var t = document.getElementById('toast');
      if (!t) return;
      t.textContent = msg; t.classList.add('on');
      clearTimeout(window.__toastT);
      window.__toastT = setTimeout(function () { t.classList.remove('on'); }, 1800);
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    load();

    var motive = $('#motive');
    motive.value = S.motive;
    motive.addEventListener('input', function () {
      S.motive = motive.value;
      $('#motiveCount').textContent = (S.motive || '').length + ' / 60';
    });
    motive.addEventListener('change', function () {
      S.motive = motive.value; putStr('motive', S.motive); touch(); renderResult();
    });

    $('#addCharBtn').onclick = addChar;
    $('#saveWorkBtn').onclick = saveWork;
    $('#goResult').onclick = function () {
      document.getElementById('s-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    var promptLink = $('#promptLink');
    if (promptLink) promptLink.addEventListener('click', function () { window.__wnSaveAll(); });
    $('#resetBtn').onclick = function () {
      var b = $('#resetBtn');
      if (b.dataset.arm === '1') {
        Object.keys(localStorage).forEach(function (k) {
          if (k.indexOf(NS) !== 0) return;
          if (k === NS + 'works' || k.indexOf(NS + 'work.') === 0) return;
          localStorage.removeItem(k);
        });
        S.works = getArr('works') || [];
        location.reload();
      } else {
        b.dataset.arm = '1'; b.textContent = '정말 전부 지울까요? 한 번 더';
        setTimeout(function () { b.dataset.arm = ''; b.textContent = '설정 전부 비우기'; }, 9000);
      }
    };

    renderAll();
  });
})();
