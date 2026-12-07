/* 역사 인물 팩션 — 탭 UI와 생성기 */
(function () {
  'use strict';
  var D = window.WN, H = window.WNH, A = null;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var St = { fig: 'hongnanpa', gap: -1, mode: '숨은 에피소드', tone: '애절', customName: '', cEvents: '', cPeople: '' };

  function api() { return window.WNAPI; }
  function put(k, v) { api().putStr('h.' + k, v == null ? '' : String(v)); }
  function get(k, d) { return api().getStr('h.' + k, d); }

  function load() {
    St.fig = get('fig', 'hongnanpa');
    St.gap = parseInt(get('gap', '-1'), 10);
    if (isNaN(St.gap)) St.gap = -1;
    St.mode = get('mode', '숨은 에피소드');
    St.tone = get('tone', '애절');
    St.customName = get('cname', '');
    St.cEvents = get('cevents', '');
    St.cPeople = get('cpeople', '');
  }

  function findFigure(id) {
    for (var i = 0; i < H.figures.length; i++) if (H.figures[i].id === id) return H.figures[i];
    return null;
  }
  function parseLines(text, withYear) {
    return String(text || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
      var m = l.match(/^(\d{3,4})\s*[.\-년]?\s*(.*)$/);
      if (withYear && m) return { y: m[1], t: m[2] || '기록', d: '' };
      return { y: '', t: l, d: '' };
    });
  }
  function parsePeople(text) {
    return String(text || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
      var p = l.split(/[:：·]/);
      return { n: (p[0] || '').trim(), r: (p[1] || '주변 인물').trim(), d: '' };
    });
  }
  function customFigure() {
    return {
      id: 'custom',
      name: St.customName || '그 인물',
      life: '', tag: '직접 입력한 인물', place: '', era: '',
      line: '직접 적은 인물. 연대기와 관계를 채우면 팩션 재료가 됩니다.',
      timeline: parseLines(St.cEvents, true),
      people: parsePeople(St.cPeople),
      src: ''
    };
  }
  function figure() { return St.fig === 'custom' ? customFigure() : (findFigure(St.fig) || H.figures[0]); }
  function gapItem() {
    var f = figure();
    if (St.gap >= 0 && f.timeline[St.gap]) return f.timeline[St.gap];
    if (!f.timeline.length) return { y: '그 해', t: '어느 날', d: '' };
    return f.timeline[Math.floor(f.timeline.length / 2)];
  }

  /* ── 출력 문장 ─────────────────────────────────── */
  function modeLine(mode, f) {
    switch (mode) {
      case '현대 인물 교차': return '낯선 옷을 입은 사람 하나가 그 앞에 서 있다. 이 시대의 말투를 쓰는 사람.';
      case '타임슬립': return '눈을 뜨니 그 사람은 백 년 뒤의 방에 누워 있고, 손에는 그 시절의 악보가 쥐여 있다.';
      case '숨은 에피소드': return '아무도 보지 못한 편지 한 장이 소매 안에 접혀 있다.';
      case '대안 역사': return '그는 이번에, 원래 열었던 문이 아니라 옆문을 연다.';
      case '후대의 추적': return '그날의 기록은 누군가에 의해 지워져 있고, 지운 사람의 이름만 남아 있다.';
    }
    return '그날, 아무도 예상하지 못한 일이 벌어진다.';
  }
  function afterLine(mode) {
    switch (mode) {
      case '현대 인물 교차': return '한 사람의 인생이 다른 시대의 눈으로 다시 읽힌다.';
      case '타임슬립': return '돌아온 사람은 아무것도 바꾸지 못했지만, 한 사람의 이름은 지켜냈다.';
      case '숨은 에피소드': return '기록되지 않았던 하루가 세상에 나온다.';
      case '대안 역사': return '역사책 한 줄이 통째로 달라진다.';
      case '후대의 추적': return '지운 사람이 오히려 가장 오래 남는다.';
    }
    return '이야기가 시작된다.';
  }

  function buildFactionPlans() {
    var f = figure(), g = gapItem();
    var y = g.y || '그 해';
    var place = f.place || '그곳';
    var mode = St.mode;
    var tone = St.tone;
    var narrator = A.S.pov || '3인칭 제한';
    var closeA = (D.narrClose[A.narrKey()] || D.narrClose.webnovel)[A.endIndex()];

    var J = A.j;
    var p1 = y + '년 ' + place + '. ' + J(f.name, '은는') + ' ' + J(g.t || '어느 날', '을를') + ' 겪는다. '
      + (g.d ? g.d + ' ' : '') + modeLine(mode, f);
    var p2 = '지금의 누군가가 ' + y + '년 ' + place + '의 ' + f.name + ' 곁에 떨어진다. 돌아오려면 '
      + (g.t || '그날') + '을 지나야 하는데, ' + modeLine('타임슬립', f);
    var p3 = J(f.name, '이가') + ' 떠난 뒤, 낡은 상자에서 ' + y + '년의 편지가 나온다. 편지에는 '
      + (g.t || '그날') + '의 일이 적혀 있고, 마지막 줄은 누군가의 필체로 덧씌워져 있다. ' + modeLine('숨은 에피소드', f);
    var p4 = '만약 ' + y + '년, ' + J(f.name, '이가') + ' 다른 선택을 했다면. ' + afterLine('대안 역사');

    var plans = [
      { no: 1, tag: '정통 팩션', text: p1, note: '연대기의 한 칸에 소설의 장면을 끼워 넣는 기본형.' },
      { no: 2, tag: '시간의 틈', text: p2, note: '지금의 인물을 그 시대로 데려가는 형태.' },
      { no: 3, tag: '숨은 기록', text: p3, note: '편지·상자·장부 하나로 빈칸을 메우는 형태.' },
      { no: 4, tag: '대안 역사', text: p4, note: '실존의 갈림길에서 다른 문을 여는 형태.' }
    ];
    plans.forEach(function (p) { p.close = closeA; p.tone = tone; p.narr = narrator; });
    return plans;
  }

  function sceneSample(f, g) {
    var ctx = {
      char: { name: f.name, job: '', voice: '' },
      place: (g.y ? g.y + '년 ' : '') + (f.place || '그곳'),
      time: f.era || g.y || '그날',
      say: '이 일은 아무에게도 말하지 마시오.'
    };
    return A.sceneLines(ctx);
  }

  /* ── 렌더 ──────────────────────────────────────── */
  function renderFigures() {
    var box = $('#figBox'); if (!box) return;
    box.innerHTML = '';
    var row = A.el('div', 'chips');
    var list = H.figures.map(function (f) { return f.name; });
    list.forEach(function (n) {
      var f = findFigure(H.figures.filter(function (x) { return x.name === n; })[0].id);
      var b = A.chip(n, St.fig === f.id);
      b.onclick = function () { St.fig = f.id; put('fig', f.id); St.gap = -1; put('gap', '-1'); renderAllF(); };
      row.appendChild(b);
    });
    var cb = A.chip(St.customName ? St.customName : '+ 직접 입력', St.fig === 'custom', 'add');
    cb.onclick = function () {
      var w = A.el('div', 'customrow');
      var i = document.createElement('input'); i.type = 'text'; i.placeholder = '인물 이름 (예: 홍난파)'; i.value = St.customName;
      var ok = A.el('button', 'mini-ok', '넣기'); ok.type = 'button';
      var no = A.el('button', 'mini-no', '취소'); no.type = 'button';
      ok.onclick = function () {
        St.customName = i.value.trim() || '그 인물'; St.fig = 'custom';
        put('cname', St.customName); put('fig', 'custom'); St.gap = -1; put('gap', '-1');
        w.remove(); renderAllF();
      };
      no.onclick = function () { w.remove(); };
      w.appendChild(i); w.appendChild(ok); w.appendChild(no);
      box.appendChild(w); i.focus();
    };
    row.appendChild(cb);
    box.appendChild(row);
  }

  function renderIntro() {
    var box = $('#figIntro'); if (!box) return;
    var f = figure();
    box.innerHTML = '';
    var head = A.el('div', 'fi-head');
    head.appendChild(A.el('strong', 'fi-name', f.name));
    if (f.life) head.appendChild(A.el('span', 'fi-life', f.life));
    head.appendChild(A.el('span', 'fi-tag', f.tag));
    box.appendChild(head);
    box.appendChild(A.el('p', 'fi-line', f.line));
    if (f.src) {
      var src = A.el('p', 'fi-src', '연대기 출처: ' + f.src + ' (한국어 위키백과)');
      box.appendChild(src);
    }
    if (St.fig === 'custom') {
      var wrap = A.el('div', 'custom-form');
      var l1 = A.el('label', 'cc-label', '연대기 — 한 줄에 하나, 앞에 연도를 쓰면 정렬됩니다');
      var t1 = document.createElement('textarea'); t1.rows = 5; t1.placeholder = '1910 중앙기독교청년회 입학\n1920 〈애수〉 작곡\n1941 세상을 떠나다';
      t1.value = St.cEvents;
      t1.addEventListener('change', function () { St.cEvents = t1.value; put('cevents', St.cEvents); renderTimeline(); renderResult(); });
      var l2 = A.el('label', 'cc-label', '주변 인물 — 한 줄에 "이름:관계"');
      var t2 = document.createElement('textarea'); t2.rows = 4; t2.placeholder = '김형준:이웃\n김천애:소프라노';
      t2.value = St.cPeople;
      t2.addEventListener('change', function () { St.cPeople = t2.value; put('cpeople', St.cPeople); renderPeople(); renderResult(); });
      wrap.appendChild(l1); wrap.appendChild(t1); wrap.appendChild(l2); wrap.appendChild(t2);
      box.appendChild(wrap);
    }
  }

  function renderTimeline() {
    var box = $('#figTimeline'); if (!box) return;
    var f = figure(); box.innerHTML = '';
    if (!f.timeline.length) {
      box.appendChild(A.el('p', 'hint', '연대기를 위 칸에 적으면 여기에 연도순 카드가 생깁니다.'));
      return;
    }
    var g = gapItem();
    var list = A.el('ol', 'timeline');
    f.timeline.forEach(function (e, i) {
      var li = A.el('li', 'tcard' + (St.gap === i ? ' sel' : ''));
      var head = A.el('div', 'tc-head');
      head.appendChild(A.el('span', 'tc-year', e.y || '—'));
      head.appendChild(A.el('strong', 'tc-title', e.t || '기록'));
      li.appendChild(head);
      if (e.d) li.appendChild(A.el('p', 'tc-desc', e.d));
      var b = A.el('button', 'tc-gap' + (St.gap === i ? ' on' : ''), St.gap === i ? '✓ 이 틈새에 장면' : '+ 이 틈새에 내 소설 장면 끼워넣기');
      b.type = 'button';
      b.onclick = function () {
        St.gap = (St.gap === i) ? -1 : i;
        put('gap', String(St.gap)); renderTimeline(); renderResult();
      };
      li.appendChild(b);
      list.appendChild(li);
    });
    box.appendChild(list);
    var note = $('#gapNote');
    if (note) note.textContent = St.gap >= 0 ? '고른 틈새 — ' + (g.y || '') + ' ' + (g.t || '') : '틈새를 고르면 그 자리에 장면을 끼워 넣은 1~4안이 만들어집니다.';
  }

  function renderPeople() {
    var box = $('#figPeople'); if (!box) return;
    var f = figure(); box.innerHTML = '';
    if (!f.people.length) { box.appendChild(A.el('p', 'hint', '주변 인물을 적으면 관계도가 그려집니다.')); return; }
    var map = A.el('div', 'relmap');
    var center = A.el('div', 'rel-center');
    center.appendChild(A.el('strong', null, f.name));
    center.appendChild(A.el('span', null, f.tag));
    map.appendChild(center);
    var grid = A.el('div', 'rel-grid');
    f.people.forEach(function (p) {
      var card = A.el('div', 'rel-card');
      card.appendChild(A.el('span', 'rel-r', p.r));
      card.appendChild(A.el('strong', 'rel-n', p.n));
      if (p.d) card.appendChild(A.el('p', 'rel-d', p.d));
      var add = A.el('button', 'rel-add', '＋ 인물 카드에 담기');
      add.type = 'button';
      add.onclick = function () {
        var role = /경쟁|적$|논란|배신/.test(p.r) ? '라이벌' : /부인|남편|아들|딸|형|오빠|남동생|조카|매부|아버지|어머니|조부|외숙|외조부|9촌|고종사촌|가족|모친|부친/.test(p.r) ? '주변인물' : '조력자';
        A.addCastMember(p.n, p.r, role);
        A.talk(p.n + ' 카드를 인물 탭에 담았어요');
      };
      card.appendChild(add);
      grid.appendChild(card);
    });
    map.appendChild(grid);
    box.appendChild(map);
  }

  function renderModes() {
    var box = $('#modeBox'); if (!box) return;
    box.innerHTML = '';
    box.appendChild(A.chipsRow(H.modes.map(function (m) { return m.n; }), function (n) { return St.mode === n; }, function (n) {
      St.mode = n; put('mode', n); renderModes(); renderResult();
    }));
    var tb = $('#ftoneBox'); if (!tb) return;
    tb.innerHTML = '';
    tb.appendChild(A.chipsRow(H.tones, function (n) { return St.tone === n; }, function (n) {
      St.tone = n; put('tone', n); renderModes(); renderResult();
    }));
  }

  function renderResult() {
    var box = $('#factionPlans'); if (!box) return;
    var f = figure(), g = gapItem();
    box.innerHTML = '';
    buildFactionPlans().forEach(function (p) {
      var card = A.el('article', 'plan');
      var head = A.el('div', 'plan-head');
      head.appendChild(A.el('span', 'tab', p.no + '안'));
      var hw = A.el('div', 'plan-hw');
      hw.appendChild(A.el('h3', null, p.tag));
      hw.appendChild(A.el('p', 'plan-sub', p.note));
      head.appendChild(hw);
      card.appendChild(head);
      card.appendChild(A.el('p', 'logline', p.text));
      card.appendChild(A.el('p', 'logline-close', p.close));
      var beats = A.el('ol', 'beats open');
      [['장면 목표', f.name + '의 ' + (g.t || '그날') + '을 독자가 의심하게 만든다'],
       ['갈등', (St.mode === '대안 역사' ? '역사가 정해 둔 결말과 ' + f.name + '의 선택이 부딪친다' : (f.people[0] ? A.j(f.people[0].n, '과와') + ' ' + f.name + ' 사이의 신뢰가 흔들린다' : A.j(f.name, '이가') + ' 감당할 수 없는 요구가 들어온다'))],
       ['끝 훅', '이 장면이 끝나면, 다음 연대기가 달라 보인다']
      ].forEach(function (row) {
        var li = A.el('li');
        li.appendChild(A.el('b', null, row[0].slice(0, 1)));
        li.appendChild(document.createTextNode(row[0] + ' — ' + row[1]));
        beats.appendChild(li);
      });
      card.appendChild(beats);
      box.appendChild(card);
    });

    var sc = $('#factionScene'); if (!sc) return;
    sc.innerHTML = '';
    var head = A.el('div', 'scene-head');
    head.appendChild(A.el('h3', null, f.name + ' — 첫 장면 맛보기'));
    var badges = A.el('div', 'scene-badges');
    badges.appendChild(A.el('span', 'sb', A.S.pov || '시점 자유'));
    head.appendChild(badges);
    sc.appendChild(head);
    var body = A.el('div', 'scene-body');
    sceneSample(f, g).forEach(function (t) { body.appendChild(A.el('p', null, t)); });
    sc.appendChild(body);
    sc.appendChild(A.el('p', 'hint', '문체·어미·시점은 [문체 · 어미 · 시점] 탭 값이 그대로 쓰입니다.'));
  }

  function renderNotes() {
    var box = $('#factionNotes'); if (!box) return;
    box.innerHTML = '';
    var ids = A.getArr('fworks') || [];
    if (!ids.length) { box.appendChild(A.el('p', 'hint', '저장한 팩션 노트가 없어요.')); return; }
    ids.forEach(function (id) {
      var raw = A.getStr('fwork.' + id, '');
      if (!raw) return;
      var d; try { d = JSON.parse(raw); } catch (e) { return; }
      var row = A.el('div', 'note');
      var info = A.el('div', 'note-info');
      info.appendChild(A.el('strong', null, d.title || '제목 없음'));
      info.appendChild(A.el('span', 'note-meta', (d.fig || '') + ' · ' + (d.gap || '') + ' · ' + (d.mode || '')));
      row.appendChild(info);
      var rm = A.el('button', 'note-btn danger', '✕');
      rm.type = 'button';
      rm.onclick = function () {
        if (rm.dataset.arm === '1') {
          var list = (A.getArr('fworks') || []).filter(function (x) { return String(x) !== String(id); });
          A.putArr('fworks', list);
          try { localStorage.removeItem('wn.fwork.' + id); } catch (e) {}
          renderNotes();
          return;
        }
        rm.dataset.arm = '1'; rm.textContent = '지우기?';
        setTimeout(function () { rm.dataset.arm = ''; rm.textContent = '✕'; }, 6000);
      };
      row.appendChild(rm);
      box.appendChild(row);
    });
  }

  function saveFaction() {
    var id = String(Date.now());
    var f = figure(), g = gapItem();
    var data = {
      title: f.name + ' — ' + (g.y || '') + ' ' + (g.t || '') + ' 팩션',
      fig: f.name, gap: (g.y || '') + ' ' + (g.t || ''), mode: St.mode, tone: St.tone,
      plans: buildFactionPlans().map(function (p) { return { no: p.no, tag: p.tag, text: p.text }; }),
      scene: sceneSample(f, g),
      at: new Date().toISOString()
    };
    A.putStr('fwork.' + id, JSON.stringify(data));
    var list = A.getArr('fworks') || [];
    list.unshift(id);
    A.putArr('fworks', list);
    renderNotes();
    var b = $('#fSaveBtn');
    if (b) { b.textContent = '저장됨 ✓'; setTimeout(function () { b.textContent = '이 팩션 저장'; }, 1800); }
  }

  function renderAllF() {
    renderFigures(); renderIntro(); renderTimeline(); renderPeople(); renderModes(); renderResult(); renderNotes();
  }

  /* ── 탭 ───────────────────────────────────────── */
  function showTab(which) {
    var main = $('#tab-main'), hist = $('#tab-hist');
    if (!main || !hist) return;
    var isHist = which === 'hist';
    main.hidden = isHist; hist.hidden = !isHist;
    document.querySelectorAll('.tabbtn').forEach(function (b) {
      b.classList.toggle('on', b.dataset.go === which);
      b.setAttribute('aria-selected', b.dataset.go === which ? 'true' : 'false');
    });
    var dockBtn = $('#goResult');
    if (dockBtn) dockBtn.textContent = isHist ? '팩션 1~4안' : '1~4안 보기';
    if (isHist) renderAllF();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  document.addEventListener('DOMContentLoaded', function () {
    A = api();
    if (!A) return;
    load();
    document.querySelectorAll('.tabbtn').forEach(function (b) {
      b.addEventListener('click', function () { showTab(b.dataset.go); });
    });
    var go = $('#goResult');
    if (go) go.onclick = function () {
      var hist = $('#tab-hist');
      var target = (hist && !hist.hidden) ? document.getElementById('s-faction') : document.getElementById('s-result');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    var fSave = $('#fSaveBtn');
    if (fSave) fSave.onclick = saveFaction;
    renderAllF();
  });
})();
