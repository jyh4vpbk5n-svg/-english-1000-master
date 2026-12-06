  /* ============================================================
     말씀 듣기 — 자연스러운 성경 낭독
     · 내장 본문은 미리 만들어 둔 신경망 음성 낭독(ko-KR-SunHi · en-US-Jenny)을
       재생한다. 절마다 시작 시각이 들어 있어 절 표시·절 이동이 정확하다.
     · 오디오가 없는 본문(온라인에서 불러온 장)은 기기 음성(Web Speech) 중
       가장 자연스러운 목소리를 골라 읽는다.
     ============================================================ */
  var narr = {
    mode: 'audio',            // 'audio' | 'tts'
    segs: [], seg: null, i: -1,
    items: [],                // tts 모드 문장 목록
    playing: false, paused: false,
    rate: 1, token: 0, curV: 0, total: 0,
    els: {}, timer: null
  };
  var AUDIO_IDX = null, audioIdxP = null;

  function loadAudioIndex() {
    if (audioIdxP) return audioIdxP;
    audioIdxP = fetch('audio/tts/index.json', { cache: 'no-cache' })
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
      a.addEventListener('ended', function () { if (narr.playing && narr.seg && narr.seg.lang === k) narrPlay(narr.i + 1); });
      a.addEventListener('loadeddata', function () { narrTick(); });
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
          src: 'audio/tts/' + t.src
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
    return narr.playing ? (narr.curV + '절을 읽는 중') : '';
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
      tgl.textContent = narr.paused ? '▶' : '⏸';
      tgl.setAttribute('aria-label', narr.paused ? '이어 듣기' : '일시정지');
      tgl.classList.toggle('resume', !!narr.paused);
    }
    var mref = $('#mpRef');
    if (mref && state.passage) mref.textContent = state.passage.refKo;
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
      var a = seg ? narr.els[seg.lang] : null;
      var cur = 0;
      if (seg && a) cur = Math.max(0, Math.min(seg.end - seg.start, (a.currentTime || 0) - seg.start));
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

  /* 오디오 재생 중 절 경계를 넘기면 다음 절로 */
  function narrTick() {
    if (!narr.playing || narr.mode !== 'audio' || !narr.seg) return;
    var seg = narr.seg;
    var a = narr.els[seg.lang];
    if (!a) return;
    var t = a.currentTime || 0;
    if (t < seg.end - 0.05) return;
    var nxt = narr.segs[narr.i + 1];
    if (nxt && nxt.lang === seg.lang && Math.abs(nxt.start - seg.end) < 0.05) {
      /* 같은 파일 안에서 이어 읽는 중 — 표시만 다음 절로 넘긴다 */
      narr.i++;
      narr.seg = nxt;
      narr.curV = nxt.v;
      narrHighlight(nxt.v);
      updateNarrUI();
      return;
    }
    narrPlay(narr.i + 1);
  }

  function narrPlay(i) {
    if (!narr.playing) return;
    var seg = narr.segs[i];
    if (!seg) { narrFinished(); return; }
    narr.i = i;
    narr.seg = seg;
    narr.curV = seg.v;
    narrHighlight(seg.v);
    updateNarrUI();
    narrTimerStart();
    var a = narrEl(seg.lang);
    var my = ++narr.token;
    function go() {
      if (my !== narr.token || !narr.playing) return;
      var t = a.currentTime || 0;
      if (t < seg.start - 0.25 || t > seg.end - 0.08) {
        try { a.currentTime = seg.start; } catch (e) {}
      }
      a.playbackRate = narr.rate;
      var pr = a.play();
      if (pr && pr.catch) pr.catch(function () { if (my === narr.token) ttsStart(seg.v); });
    }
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

  function audioStart(fromV) {
    var segs = narrSegsFor();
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
    narr.playing = true;
    narr.paused = false;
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
      var pr = a.play();
      if (pr && pr.catch) pr.catch(function () {
        narr.playing = false; narr.paused = false; updateNarrUI();
        ttsStart(narr.curV);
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
    narr.items = [];
    narrTimerStop();
    Object.keys(narr.els).forEach(function (k) { try { narr.els[k].pause(); } catch (e) {} });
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
    catch (e) { toast('낭독을 재생하지 못했어요'); narrStop(true); }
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
