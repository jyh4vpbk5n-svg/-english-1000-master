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
        voice: getStr('c' + id + '.voice', '')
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
  function renderGenres() {
    var box = $('#genreBox');
    box.innerHTML = '';
    D.genres.forEach(function (g) {
      var sec = el('div', 'group');
      sec.appendChild(el('h3', null, g.group));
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
    ['role', 'name', 'pers', 'job', 'voice'].forEach(function (f) { del('c' + id + '.' + f); });
    saveAllChars();
    touch(); renderWho(); renderResult();
  }

  function renderWho() {
    var box = $('#charBox'); box.innerHTML = '';
    if (!S.chars.length) box.appendChild(el('p', 'hint', '인물 카드를 하나 더해 보세요. 최소 한 명은 있어야 로그라인이 만들어집니다.'));
    S.chars.forEach(function (c) { box.appendChild(charCard(c)); });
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
    D.events.forEach(function (e) {
      var b = chip(e.n, S.events.indexOf(e.n) >= 0);
      b.onclick = function () { toggle(S.events, e.n); putArr('events', S.events); touch(); renderWhat(); renderResult(); };
      row.appendChild(b);
    });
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

    var pvBox = $('#povBox'); pvBox.innerHTML = '';
    pvBox.appendChild(chipsRow(D.povs, function (n) { return S.pov === n; }, function (n) {
      S.pov = (S.pov === n) ? '' : n; putStr('pov', S.pov); touch(); renderHow(); renderResult();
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

    var m = $('#motive');
    if (document.activeElement !== m) m.value = S.motive;
    $('#motiveCount').textContent = (S.motive || '').length + ' / 60';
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

    return [
      { no: 1, tag: (genreFams().rom ? '정통 사이다 · 로맨스' : '정통 사이다 · 성장'), note: '목표 → 행동 → 장애. 가장 안전하게 읽히는 기본형.', text: p1, fam: plan1Fam, voice: vs, motive: motiveLine },
      { no: 2, tag: '미스터리 · 긴장', note: '장소의 규칙과 단서 하나로 끌고 가는 형태.', text: p2, fam: plan2Fam, voice: vs, motive: '' },
      { no: 3, tag: '반전 강조', note: '믿음이 깨지는 순간을 전면에 세운 형태.', text: p3, fam: plan3Fam, voice: vs, motive: motiveLine },
      { no: 4, tag: '감성 · 여운', note: '상처와 회복, 사람 냄새로 가는 형태.', text: p4, fam: plan4Fam, voice: vs, motive: '' }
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

    renderIngredients(plans);
    renderTitles();

    var f = $('#fmtLine');
    var fbits = [];
    if (S.pov) fbits.push(S.pov);
    if (S.len) fbits.push(S.len);
    if (S.epLen) fbits.push(S.epLen);
    if (S.ending) fbits.push(S.ending);
    f.textContent = fbits.length ? fbits.join(' · ') : '시점·화수·엔딩은 [어떻게 & 왜]에서 고를 수 있어요.';
    var l = D.lengths.filter(function (x) { return x.n === S.len; })[0];
    $('#densityLine').textContent = l ? l.density : '';

    $('#motivLine').textContent = S.motive.trim() ? '왜 — ' + S.motive.trim() : '왜 — 주인공이 그 일을 벌이는 이유를 한 줄 적어 두면 1화 대사가 달라집니다.';
    updateDock();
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
    S.chars = (d.chars || []).map(function (c) { return { id: String(c.id), role: c.role || '주변인물', name: c.name || '', pers: c.pers || [], job: c.job || '', voice: c.voice || '' }; });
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
    renderGenres(); renderWhen(); renderWhere(); renderWho(); renderWhat(); renderHow(); renderResult(); renderNotes();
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
