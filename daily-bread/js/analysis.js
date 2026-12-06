/* ============================================================
   Daily Bread — 본문 자동 분석 엔진
   인물 · 반복 핵심어 · 장소 · 대조 표현을 찾아 프리셋 칩으로 만든다.
   window.DBA.analyze(passage, tokenIndex, koText)
     passage  : { verses:[[n,en,ko],...], id, refKo }
     tokenIndex: { 절번호: [{w:'blessed', key:'w:3-0'}, ...] }  (app.js가 렌더하며 만든다)
     koText   : { 절번호: '한글 본문' }
   ============================================================ */
window.DBA = (function () {
  'use strict';

  /* ---------- 불용어 ---------- */
  var STOP = {
    the: 1, a: 1, an: 1, and: 1, or: 1, but: 1, if: 1, then: 1, than: 1, that: 1,
    this: 1, these: 1, those: 1, of: 1, to: 1, in: 1, on: 1, at: 1, by: 1, for: 1,
    with: 1, from: 1, as: 1, is: 1, are: 1, was: 1, were: 1, be: 1, been: 1, being: 1,
    am: 1, do: 1, does: 1, did: 1, have: 1, has: 1, had: 1, not: 1, no: 1, nor: 1,
    so: 1, such: 1, it: 1, its: 1, he: 1, she: 1, they: 1, them: 1, his: 1, her: 1,
    their: 1, you: 1, your: 1, yours: 1, we: 1, our: 1, us: 1, i: 1, me: 1, my: 1,
    mine: 1, who: 1, whom: 1, which: 1, what: 1, when: 1, where: 1, why: 1, how: 1,
    all: 1, any: 1, both: 1, each: 1, few: 1, more: 1, most: 1, other: 1, some: 1,
    own: 1, same: 1, too: 1, very: 1, can: 1, will: 1, would: 1, shall: 1, should: 1,
    may: 1, might: 1, must: 1, just: 1, now: 1, also: 1, there: 1, here: 1, up: 1,
    down: 1, out: 1, over: 1, under: 1, again: 1, once: 1, about: 1, into: 1,
    through: 1, during: 1, before: 1, after: 1, above: 1, below: 1, between: 1,
    against: 1, because: 1, while: 1, until: 1, upon: 1, off: 1, away: 1, one: 1,
    ones: 1, oneself: 1, himself: 1, herself: 1, themselves: 1, itself: 1, myself: 1,
    anyone: 1, whoever: 1, someone: 1, everyone: 1, nobody: 1, nothing: 1, something: 1,
    anything: 1, others: 1, another: 1, either: 1, neither: 1, whether: 1, whatever: 1,
    our: 1, you: 1, yeah: 1, thus: 1, therefore: 1, yet: 1, however: 1, instead: 1,
    rather: 1, even: 1, only: 1, ever: 1, never: 1, still: 1, well: 1, like: 1,
    /* 성경 서사에서 자주 반복되지만 주제어가 아닌 동사·호칭 */
    say: 1, says: 1, said: 1, saying: 1, tell: 1, tells: 1, told: 1, speak: 1, spoke: 1,
    come: 1, comes: 1, came: 1, coming: 1, go: 1, goes: 1, went: 1, going: 1, gone: 1,
    give: 1, gives: 1, gave: 1, given: 1, take: 1, takes: 1, took: 1, taken: 1,
    make: 1, makes: 1, made: 1, do: 1, does: 1, did: 1, done: 1, see: 1, sees: 1,
    saw: 1, seen: 1, look: 1, looks: 1, looked: 1, know: 1, knows: 1, knew: 1,
    known: 1, think: 1, thought: 1, bring: 1, brought: 1, put: 1, set: 1, let: 1,
    man: 1, men: 1, woman: 1, women: 1, people: 1, person: 1, thing: 1, things: 1,
    way: 1, ways: 1, day: 1, days: 1, time: 1, times: 1, now: 1, then: 1, also: 1,
    very: 1, much: 1, many: 1, great: 1, good: 1, every: 1, according: 1, throughout: 1,
    within: 1, without: 1, toward: 1, towards: 1, among: 1, beside: 1, besides: 1
  };

  /* ---------- 인물 사전 ---------- */
  var PEOPLE = [
    { id: 'god', label: 'God', ko: '하나님', needles: [['god'], ['god’s'], ["god's"]], koN: ['하나님'] },
    { id: 'lord', label: 'Lord', ko: '주님', needles: [['lord'], ['lord’s'], ["lord's"]], koN: ['주님', '주께', '주를', '주가', '주여', '주 앞에', '주님께'] },
    { id: 'jesus', label: 'Jesus', ko: '예수', needles: [['jesus']], koN: ['예수'] },
    { id: 'christ', label: 'Christ', ko: '그리스도', needles: [['christ'], ['messiah']], koN: ['그리스도', '메시야', '메시아'] },
    { id: 'spirit', label: 'Spirit', ko: '성령', needles: [['spirit'], ['spirit’s']], koN: ['성령'] },
    { id: 'father', label: 'Father', ko: '아버지', needles: [['father']], koN: ['아버지'] },
    { id: 'son', label: 'Son', ko: '아들', needles: [['son'], ['son of man'], ['son of god']], koN: ['아들'] },
    { id: 'disciples', label: 'disciples', ko: '제자', needles: [['disciple'], ['disciples']], koN: ['제자'] },
    { id: 'pharisees', label: 'Pharisees', ko: '바리새인', needles: [['pharisee'], ['pharisees']], koN: ['바리새인'] },
    { id: 'scribes', label: 'scribes', ko: '서기관', needles: [['scribe'], ['scribes']], koN: ['서기관'] },
    { id: 'sadducees', label: 'Sadducees', ko: '사두개인', needles: [['sadducee'], ['sadducees']], koN: ['사두개인'] },
    { id: 'abraham', label: 'Abraham', ko: '아브라함', needles: [['abraham']], koN: ['아브라함'] },
    { id: 'moses', label: 'Moses', ko: '모세', needles: [['moses']], koN: ['모세'] },
    { id: 'david', label: 'David', ko: '다윗', needles: [['david']], koN: ['다윗'] },
    { id: 'paul', label: 'Paul', ko: '바울', needles: [['paul'], ['saul']], koN: ['바울', '사울'] },
    { id: 'peter', label: 'Peter', ko: '베드로', needles: [['peter'], ['simon']], koN: ['베드로', '시몬'] },
    { id: 'john', label: 'John', ko: '요한', needles: [['john']], koN: ['요한'] },
    { id: 'prophets', label: 'prophets', ko: '선지자', needles: [['prophet'], ['prophets']], koN: ['선지자'] },
    { id: 'gentiles', label: 'Gentiles', ko: '이방인', needles: [['gentile'], ['gentiles']], koN: ['이방인'] },
    { id: 'angels', label: 'angels', ko: '천사', needles: [['angel'], ['angels']], koN: ['천사'] },
    { id: 'satan', label: 'Satan', ko: '사탄', needles: [['satan'], ['devil']], koN: ['사탄', '마귀'] },
    { id: 'crowds', label: 'crowds', ko: '무리', needles: [['crowd'], ['crowds'], ['multitude']], koN: ['무리'] },
    { id: 'neighbor', label: 'neighbor', ko: '이웃', needles: [['neighbor'], ['neighbours'], ['neighbors']], koN: ['이웃'] },
    { id: 'enemy', label: 'enemies', ko: '원수', needles: [['enemy'], ['enemies']], koN: ['원수'] },
    { id: 'brother', label: 'brother', ko: '형제', needles: [['brother'], ['brothers'], ['brethren']], koN: ['형제'] },
    { id: 'children', label: 'children', ko: '자녀', needles: [['child'], ['children'], ['sons'], ['daughters']], koN: ['자녀', '아이'] },
    { id: 'synagogue', label: 'rulers', ko: '관원', needles: [['ruler'], ['rulers'], ['elder'], ['elders']], koN: ['관원', '장로'] }
  ];

  /* ---------- 일반 장소어 ---------- */
  var GEN_PLACES = [
    { id: 'gen-heaven', label: 'heaven', ko: '하늘', needles: [['heaven'], ['heavens'], ['heavenly']], koN: ['하늘'] },
    { id: 'gen-earth', label: 'earth', ko: '땅', needles: [['earth'], ['earthly']], koN: ['땅'] },
    { id: 'gen-world', label: 'world', ko: '세상', needles: [['world']], koN: ['세상'] },
    { id: 'gen-mountain', label: 'mountain', ko: '산', needles: [['mountain'], ['mountains'], ['hill'], ['hills']], koN: ['산', '언덕'] },
    { id: 'gen-temple', label: 'temple', ko: '성전', needles: [['temple']], koN: ['성전'] },
    { id: 'gen-synagogue', label: 'synagogue', ko: '회당', needles: [['synagogue'], ['synagogues']], koN: ['회당'] },
    { id: 'gen-sea', label: 'sea', ko: '바다', needles: [['sea'], ['seas'], ['lake']], koN: ['바다', '호수'] },
    { id: 'gen-river', label: 'river', ko: '강', needles: [['river'], ['rivers'], ['stream'], ['streams']], koN: ['강', '시내'] },
    { id: 'gen-wilderness', label: 'wilderness', ko: '광야', needles: [['wilderness'], ['desert'], ['desolate']], koN: ['광야', '사막'] },
    { id: 'gen-city', label: 'city', ko: '성', needles: [['city'], ['cities'], ['town'], ['village']], koN: ['성읍', '도시', '동네'] },
    { id: 'gen-land', label: 'land', ko: '땅', needles: [['land'], ['ground'], ['field'], ['fields']], koN: ['땅', '밭'] },
    { id: 'gen-garden', label: 'garden', ko: '동산', needles: [['garden'], ['vineyard']], koN: ['동산', '포도원'] },
    { id: 'gen-house', label: 'house', ko: '집', needles: [['house'], ['houses'], ['home']], koN: ['집', '가정'] },
    { id: 'gen-sky', label: 'sky', ko: '하늘', needles: [['sky'], ['skies'], ['air']], koN: ['하늘'] }
  ];

  /* ---------- 대조 표현 ---------- */
  var CONTRAST = [
    { id: 'but', label: 'but', ko: '그러나', needles: [['but']], koN: ['그러나', '하지만', '그러나'] },
    { id: 'yet', label: 'yet', ko: '그러나', needles: [['yet']], koN: ['그러나', '그러나도'] },
    { id: 'however', label: 'however', ko: '그러나', needles: [['however']], koN: ['그러나'] },
    { id: 'instead', label: 'instead', ko: '도리어', needles: [['instead']], koN: ['도리어', '오히려'] },
    { id: 'rather', label: 'rather', ko: '오히려', needles: [['rather']], koN: ['오히려'] },
    { id: 'otherwise', label: 'otherwise', ko: '그렇지 않으면', needles: [['otherwise']], koN: ['그렇지 아니하면'] },
    { id: 'unless', label: 'unless', ko: '만일 …아니면', needles: [['unless']], koN: ['아니면', '만일'] },
    { id: 'heard-tell', label: '들었으나 → 이르노니', ko: '들은 바와 이르노니', needles: [['heard']], koN: ['들었으나', '들었으되'], minCount: 2 }
  ];

  /* ---------- 대조 쌍 ---------- */
  var PAIRS = [
    { id: 'pair-light-dark', label: '빛 ↔ 어둠', needles: [['light'], ['darkness'], ['dark']], koN: ['빛', '어두움', '어둠'] },
    { id: 'pair-flesh-spirit', label: '육체 ↔ 영', needles: [['flesh'], ['spirit']], koN: ['육체', '성령', '영'] },
    { id: 'pair-life-death', label: '생명 ↔ 사망', needles: [['life'], ['death'], ['die'], ['dead']], koN: ['생명', '사망', '죽음'] },
    { id: 'pair-heaven-earth', label: '하늘 ↔ 땅', needles: [['heaven'], ['earth']], koN: ['하늘', '땅'] },
    { id: 'pair-good-evil', label: '선 ↔ 악', needles: [['good'], ['evil']], koN: ['선', '악'] },
    { id: 'pair-righteous-un', label: '의 ↔ 불의', needles: [['righteous'], ['unrighteous'], ['wicked']], koN: ['의로운', '불의한', '악인'] },
    { id: 'pair-rich-poor', label: '부요 ↔ 가난', needles: [['rich'], ['poor']], koN: ['부요', '가난'] },
    { id: 'pair-faith-works', label: '믿음 ↔ 행위', needles: [['faith'], ['works'], ['deeds']], koN: ['믿음', '행위', '행함'] },
    { id: 'pair-law-grace', label: '율법 ↔ 은혜', needles: [['law'], ['grace']], koN: ['율법', '은혜'] },
    { id: 'pair-free-slave', label: '자유 ↔ 종', needles: [['free'], ['freedom'], ['slave'], ['slaves'], ['bondage']], koN: ['자유', '종', '노예'] },
    { id: 'pair-first-last', label: '처음 ↔ 나중', needles: [['first'], ['last']], koN: ['처음', '나중', '먼저', '나중에'] },
    { id: 'pair-old-new', label: '옛 것 ↔ 새 것', needles: [['old'], ['new']], koN: ['옛', '새'] },
    { id: 'pair-bless-curse', label: '복 ↔ 저주', needles: [['bless'], ['blessed'], ['blessing'], ['curse'], ['cursed']], koN: ['복', '저주'] },
    { id: 'pair-wide-narrow', label: '넓은 문 ↔ 좁은 문', needles: [['wide'], ['narrow']], koN: ['넓은', '좁은'] },
    { id: 'pair-truth-lie', label: '진리 ↔ 거짓', needles: [['truth'], ['false'], ['falsehood'], ['lie']], koN: ['진리', '거짓'] }
  ];

  /* ---------- 한글 불용어 ---------- */
  var KO_STOP = {
    그리고: 1, 그러나: 1, 그러므로: 1, 그런데: 1, 너희: 1, 우리: 1, 저희: 1, 그들: 1,
    이것: 1, 그것: 1, 저것: 1, 모든: 1, 여러: 1, 사람: 1, 이르시되: 1, 이르노니: 1,
    하시니라: 1, 하시고: 1, 하시며: 1, 하시매: 1, 하는: 1, 있는: 1, 없어: 1, 같이: 1,
    그러면: 1, 이제: 1, 오직: 1, 또한: 1, 만일: 1, 누구든지: 1, 무엇이든지: 1,
    아무: 1, 대하여: 1, 위하여: 1, 통해: 1, 때문: 1, 그가: 1, 내가: 1, 네가: 1,
    너를: 1, 나를: 1, 자기: 1, 서로: 1, 이것을: 1, 그것을: 1
  };

  /* ---------- helpers ---------- */
  function phraseLen(ph) { return ph.length; }

  function countInSeq(seq, phrase) {
    // seq: array of lowercase words ; phrase: array of lowercase words
    var n = 0, i = 0, L = phraseLen(phrase);
    if (!L) return 0;
    while (i <= seq.length - L) {
      var ok = true;
      for (var k = 0; k < L; k++) if (seq[i + k] !== phrase[k]) { ok = false; break; }
      if (ok) { n++; i += L; } else i++;
    }
    return n;
  }

  function makeItem(base, count) {
    return { id: base.id, label: base.label, ko: base.ko || '', count: count, needles: base.needles, koN: base.koN || [], placeId: base.placeId || null };
  }

  function sortByCount(list, limit) {
    list.sort(function (a, b) { return b.count - a.count || a.label.localeCompare(b.label); });
    return limit ? list.slice(0, limit) : list;
  }

  /* ---------- place lexicon (PLACES + 일반 장소어) ---------- */
  var PLACE_LEX = null;
  function placeLexicon() {
    if (PLACE_LEX) return PLACE_LEX;
    var list = [];
    var seen = {};
    var places = window.PLACES || [];
    places.forEach(function (p) {
      var needles = [];
      (p.aliases || []).forEach(function (a) {
        var clean = String(a).toLowerCase().replace(/[’']/g, "'").trim();
        if (clean) needles.push(clean.split(/\s+/));
      });
      if (!needles.length) needles.push([String(p.en).toLowerCase()]);
      list.push({
        id: 'place-' + p.id, label: p.en.toLowerCase(), ko: p.ko,
        needles: needles, koN: [p.ko], placeId: p.id, major: true
      });
      seen[p.id] = 1;
    });
    GEN_PLACES.forEach(function (gp) {
      list.push({
        id: gp.id, label: gp.label, ko: gp.ko,
        needles: gp.needles, koN: gp.koN, placeId: null, major: false
      });
    });
    PLACE_LEX = list;
    return list;
  }

  /* ---------- 본문 분석 ---------- */
  function analyze(passage, tokenIndex, koText) {
    var verses = (passage && passage.verses) || [];
    var seqByV = {};
    var totalWords = 0;
    var freq = {};
    var order = [];

    verses.forEach(function (row) {
      var v = row[0];
      var units = (tokenIndex && tokenIndex[v]) || [];
      var seq = [];
      units.forEach(function (u) {
        var w = String(u.w || '').toLowerCase().replace(/[’']s$/, '');
        if (!w) return;
        seq.push(w);
        totalWords++;
        if (w.length >= 3 && !STOP[w] && !/^\d+$/.test(w)) {
          if (freq[w] == null) { freq[w] = 0; order.push(w); }
          freq[w]++;
        }
      });
      seqByV[v] = seq;
    });

    var koOnly = totalWords < 15;
    var koSeqByV = {};

    /* --- 반복 핵심어 --- */
    var repeats = [];
    if (!koOnly) {
      repeats = order.map(function (w) {
        return { id: 'rep-' + w, label: w, ko: '', count: freq[w], needles: [[w]], koN: [] };
      }).filter(function (x) { return x.count >= 2; });
      repeats = sortByCount(repeats, 6);
    } else {
      /* 한글 본문: 단어 빈도 */
      var kf = {}, ko = [];
      Object.keys(koText || {}).forEach(function (v) {
        var txt = String(koText[v] || '');
        var words = txt.match(/[가-힣]{2,}/g) || [];
        var seq = [];
        words.forEach(function (raw) {
          var w = raw.replace(/(은|는|이|가|을|를|에|의|도|와|과|으로|로|에서|에게|보다|처럼|까지|부터|만|라|고|며|서|나|니|다|여|아|야)$/, '');
          if (w.length < 2 || KO_STOP[w] || KO_STOP[raw]) return;
          seq.push(w);
          if (kf[w] == null) { kf[w] = 0; ko.push(w); }
          kf[w]++;
        });
        koSeqByV[v] = seq;
      });
      repeats = ko.map(function (w) {
        return { id: 'rep-ko-' + w, label: w, ko: w, count: kf[w], needles: [], koN: [w] };
      }).filter(function (x) { return x.count >= 2; }).sort(function (a, b) { return b.count - a.count; }).slice(0, 6);
    }

    /* --- 인물 --- */
    var people = [];
    PEOPLE.forEach(function (p) {
      var c = 0;
      for (var v in seqByV) c += p.needles.reduce(function (s, ph) { return s + countInSeq(seqByV[v], ph); }, 0);
      if (!koOnly && c > 0) people.push(makeItem(p, c));
    });
    if (koOnly) {
      var allKo = Object.keys(koText || {}).map(function (v) { return String(koText[v] || ''); }).join(' ');
      PEOPLE.forEach(function (p) {
        var c = 0;
        (p.koN || []).forEach(function (n) { c += allKo.split(n).length - 1; });
        if (c > 0) people.push(makeItem(p, c));
      });
    }
    people = sortByCount(people, 8);

    /* --- 장소 --- */
    var places = [];
    var lex = placeLexicon();
    var placeFreq = {};
    lex.forEach(function (pl) {
      var c = 0;
      if (!koOnly) {
        for (var v in seqByV) c += pl.needles.reduce(function (s, ph) { return s + countInSeq(seqByV[v], ph); }, 0);
      } else {
        var koAll = Object.keys(koText || {}).map(function (x) { return String(koText[x] || ''); }).join(' ');
        (pl.koN || []).forEach(function (n) { c += koAll.split(n).length - 1; });
      }
      if (c > 0) placeFreq[pl.id] = { pl: pl, c: c };
    });
    Object.keys(placeFreq).forEach(function (id) {
      var o = placeFreq[id];
      places.push({ id: id, label: o.pl.label, ko: o.pl.ko, count: o.c, needles: o.pl.needles, koN: o.pl.koN, placeId: o.pl.placeId });
    });
    places = sortByCount(places, 10);

    /* --- 대조 --- */
    var contrasts = [];
    CONTRAST.forEach(function (c) {
      var count = 0;
      if (!koOnly) {
        for (var v in seqByV) count += c.needles.reduce(function (s, ph) { return s + countInSeq(seqByV[v], ph); }, 0);
      } else {
        var koAll = Object.keys(koText || {}).map(function (x) { return String(koText[x] || ''); }).join(' ');
        (c.koN || []).forEach(function (n) { count += koAll.split(n).length - 1; });
      }
      if (count >= (c.minCount || 1)) contrasts.push(makeItem(c, count));
    });
    if (!koOnly) {
      PAIRS.forEach(function (p) {
        var hits = p.needles.map(function (ph) {
          var c = 0;
          for (var v in seqByV) c += countInSeq(seqByV[v], ph);
          return c;
        }).filter(function (c) { return c > 0; });
        if (hits.length >= 2) {
          contrasts.push({ id: p.id, label: p.label, ko: p.label, count: Math.round(hits.reduce(function (a, b) { return a + b; }, 0) / 2), needles: p.needles, koN: p.koN, pair: true });
        }
      });
    }
    contrasts = sortByCount(contrasts, 6);

    return {
      people: people,
      repeats: repeats,
      places: places,
      contrasts: contrasts,
      /* 화면 쪽에서 쓰는 단수 키 (카테고리 이름과 맞춤) */
      repeat: repeats,
      place: places,
      contrast: contrasts,
      totalWords: totalWords,
      koOnly: koOnly,
      seqByV: koOnly ? koSeqByV : seqByV,
      hasAny: !!(people.length || repeats.length || places.length || contrasts.length)
    };
  }

  /* ---------- 자동 해석 가이드 ---------- */
  function autoGuide(model, ctx) {
    var rep = (model.repeats || []).filter(function (r) { return r.count >= 2; });
    var con = model.contrasts || [];
    var peo = model.people || [];
    function cap(w) { return w ? w.charAt(0).toUpperCase() + w.slice(1) : w; }
    var best = rep[0] ? cap(rep[0].label) + '(' + rep[0].count + '회)' : '';
    var second = rep[1] ? cap(rep[1].label) + '(' + rep[1].count + '회)' : '';
    var contrastKey = con[0] ? con[0].label : '';

    var theme = rep.length
      ? '이 장은 ‘' + best + '’' + (second ? '와 ‘' + second + '’' : '') + '가 거듭 나오며 그 뜻을 새기게 합니다.'
      : (peo.length ? '이 장은 ' + peo.slice(0, 2).map(function (p) { return p.ko || p.label; }).join('·') + '가 등장하는 사건 속에서 하나님의 뜻을 보여 줍니다.' : '이 장은 짧은 본문 속에서 한 가지 메시지에 집중하게 합니다.');

    var pattern = [];
    if (rep.length) {
      pattern.push('반복: ' + rep.slice(0, 3).map(function (r) { return '‘' + cap(r.label) + '’ ' + r.count + '회'; }).join(', '));
    }
    if (contrastKey) {
      pattern.push('대조: ‘' + contrastKey + '’' + (con.length > 1 ? ' 외 ' + (con.length - 1) + '개' : ''));
    }
    if (model.places && model.places.length) {
      var seenPl = {};
      var plNames = [];
      model.places.forEach(function (p) {
        var nm = p.ko || p.label;
        if (nm && !seenPl[nm]) { seenPl[nm] = 1; plNames.push(nm); }
      });
      pattern.push('장소: ' + plNames.slice(0, 3).join('·'));
    }
    var patternText = pattern.length
      ? pattern.join(' · ') + ' — 같은 단어가 다시 나올 때마다 강조가 더해지고, 대조되는 두 편이 메시지의 양쪽을 이룹니다.'
      : '이 장은 반복과 대조가 뚜렷하지 않아, 절의 흐름과 문맥을 따라가며 읽는 것이 좋습니다.';

    var godText = peo.length
      ? '본문에 드러난 인물·호칭: ' + peo.slice(0, 4).map(function (p) { return p.ko || p.label; }).join(', ') + '. 그분이 하시는 말과 행동을 모아 보면 이 장의 하나님이 어떤 분인지 보입니다.'
      : '이 장에서 하나님(또는 예수님)이 직접 말하시거나 행하시는 부분을 표시해 보세요. 그 문장이 이 장의 하나님을 보여 줍니다.';

    var q = [];
    if (rep.length) {
      var also = rep[1] ? ' ‘' + cap(rep[1].label) + '’(' + rep[1].count + '회)도 함께 나옵니다.' : '';
      q.push('이 장에서 ‘' + cap(rep[0].label) + '’(' + rep[0].count + '회)가 반복됩니다.' + also +
        ' 왜 이 표현을 강조했는지, 반복될 때마다 뜻이 어떻게 깊어지는지 적어 보세요.');
    }
    if (contrastKey) q.push('‘' + contrastKey + '’로 갈라지는 두 편(대조)은 무엇이며, 왜 이 대조를 강조했는지 적어 보세요.');
    if (peo.length) q.push('본문의 인물(' + peo.slice(0, 2).map(function (p) { return p.ko || p.label; }).join(', ') + ') 가운데 내가 가장 닮은 사람은 누구이며, 그 사람에게 하나님이 하시는 말씀은 무엇입니까?');
    if (!q.length) q.push('이 장에서 가장 마음에 남는 한 절은 무엇이며, 그 이유는 무엇입니까?', '이 본문이 오늘 나의 삶에 요구하는 한 가지는 무엇입니까?');
    q = q.slice(0, 3);

    return { theme: theme, pattern: patternText, god: godText, q: q, auto: true };
  }

  return {
    analyze: analyze,
    autoGuide: autoGuide,
    stopwords: STOP
  };
})();
