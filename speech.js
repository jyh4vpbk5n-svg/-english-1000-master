/* =====================================================================
   슈퍼보카 음성인식 코치 (SpeechCoach)
   - 한국인 발음·연음을 너그럽게 인정하는 매칭 (단어 / 예문)
   - 틀렸을 때 '어디가 어떻게 다른지 + 어떻게 고치는지' 한글 피드백
   데이터: ipa.js 의 window.IPA_MAP (미국식 IPA)
   ===================================================================== */
(function (global) {
  "use strict";

  /* ---------- 공통 ---------- */
  function letters(s) {
    return String(s == null ? "" : s).toLowerCase()
      .replace(/[’']/g, "'")
      .replace(/[^a-z' ]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  function wordsOf(s) {
    var t = letters(s);
    return t ? t.split(" ") : [];
  }
  function lev(a, b) {
    var m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }
  function ratio(a, b) {
    if (!a && !b) return 1;
    var m = Math.max(a.length, b.length);
    return m ? Math.max(0, 1 - lev(a, b) / m) : 0;
  }

  /* ---------- 소리 열쇠 (철자 → 한국인 혼동을 묶은 소리 기호) ----------
     자음: P=ㅍ/ㅂ/f/v, T=ㄷ/ㅌ/th, K=ㄱ/ㅋ, S=ㅅ/ㅈ/ʃ, J=ㅈ/ㅊ/dʒ, R=ㄹ/r/l,
           M=ㅁ, N=ㄴ, G=ㅇ(ng), H=ㅎ, W=ㅜ, Y=ㅣ
     모음: E=앞모음(i,e,æ), A=가운데·뒤모음(a,o,u,ə,ʌ)                       */
  /* 각 소리는 한 글자 기호로만 만든다 (P T K S J R M N G H W Y A E) */
  var DIGRAPHS = [
    ["tion", "S"], ["sion", "J"], ["cious", "S"], ["tious", "S"],
    ["ough", "A"], ["augh", "A"], ["eigh", "E"], ["igh", "A"],
    ["alk", "OK"], ["olk", "OK"],
    ["tch", "J"], ["dge", "J"], ["sch", "SK"], ["ch", "J"], ["sh", "S"],
    ["th", "S"], ["ph", "P"], ["wh", "W"], ["ck", "K"], ["gh", ""], ["ng", "G"],
    ["oo", "A"], ["ee", "E"], ["ea", "E"], ["ai", "E"], ["ay", "E"],
    ["ei", "E"], ["ey", "E"], ["oa", "A"], ["ow", "A"], ["ou", "A"],
    ["au", "AO"], ["aw", "AO"], ["oi", "A"], ["oy", "A"], ["ue", "A"],
    ["ew", "A"], ["ie", "E"], ["qu", "KW"]
  ];
  var SINGLE = {
    a: "A", e: "E", i: "E", o: "A", u: "A", y: "E",
    b: "P", c: "K", d: "T", f: "P", g: "K", h: "H", j: "J", k: "K",
    l: "R", m: "M", n: "N", p: "P", q: "K", r: "R", s: "S", t: "T",
    v: "P", w: "W", x: "KS", z: "S"
  };
  /* 소리 열쇠에서 모음으로 쓰는 기호 */
  function isVowelSym(c) {
    return "AEIOUY".indexOf(c) >= 0;
  }
  function phonKey(word) {
    var w = String(word || "").toLowerCase().replace(/[^a-z]/g, "");
    if (!w) return "";
    /* -es / -ed 끝의 묵음 e (clothes → cloths, makes → maks, worked → workd) */
    w = w.replace(/([^aeiousxz])es$/, "$1s").replace(/([^aeiousxz])ed$/, "$1d");
    var out = [], i = 0, n = w.length;
    while (i < n) {
      var hit = null;
      for (var k = 0; k < DIGRAPHS.length; k++) {
        var d = DIGRAPHS[k][0];
        if (w.substr(i, d.length) === d) { hit = DIGRAPHS[k]; break; }
      }
      if (hit) {
        out.push(hit[1]);
        i += hit[0].length;
        continue;
      }
      var ch = w.charAt(i);
      if (ch === "c") {
        var nx = w.charAt(i + 1);
        out.push(nx && "eiy".indexOf(nx) >= 0 ? "S" : "K");
      } else if (ch === "g") {
        var nx2 = w.charAt(i + 1);
        out.push(nx2 && "eiy".indexOf(nx2) >= 0 ? "J" : "K");
      } else if (ch === "'") {
        /* 무시 */
      } else {
        out.push(SINGLE[ch] || ch.toUpperCase());
      }
      i++;
    }
    /* 중복 자음·모음 기호 합치기 (afford → a f f o r d = A P A R T) */
    var key = "";
    for (var j = 0; j < out.length; j++) {
      var sym = out[j];
      if (!sym) continue;
      if (key.charAt(key.length - 1) === sym) continue;
      key += sym;
    }
    /* 마지막 묵음 e 흘리기: 'make' → M A K E → M A K (철자가 e로 끝날 때만) */
    if (key.length > 2 && key.charAt(key.length - 1) === "E" && w.charAt(w.length - 1) === "e" && "aeiou".indexOf(w.charAt(w.length - 2)) < 0) {
      var prevc = key.charAt(key.length - 2);
      if (!isVowelSym(prevc)) key = key.slice(0, -1);
    }
    return key;
  }
  function skeleton(key) {
    var s = "";
    for (var i = 0; i < key.length; i++) if (!isVowelSym(key.charAt(i))) s += key.charAt(i);
    return s;
  }
  function vowelCount(key) {
    var c = 0;
    for (var i = 0; i < key.length; i++) if (isVowelSym(key.charAt(i))) c++;
    return c;
  }
  function phonRatio(a, b) { return ratio(phonKey(a), phonKey(b)); }
  /* ---------- 망설임·감탄사 거르기 ----------
     "그 단어는 에... 음... 어덜트" 처럼 중간에 감탄사가 섞여도 본문만 보고 채점한다.
     목표 문장에 실제로 들어 있는 낱말(so, like, oh ...)은 그대로 둔다. */
  var FILLER_BASE = ["uh", "um", "er", "erm", "ah", "eh", "hmm", "hm", "mm", "mmm",
    "oh", "o", "huh", "mmmh", "shh", "psst", "like", "well", "so", "just", "now", "okay", "ok"];
  var FILLER_SET = {};
  FILLER_BASE.forEach(function (w) { FILLER_SET[w] = 1; });
  /* 길게 늘인 형태(uuh, ummm, ehhh, hmmm ...)도 같은 감탄사로 본다 */
  function isFillerWord(w) { return !!FILLER_SET[w] || /^(u+h+|u+m+|e+r+m*|a+h+|e+h+|h+m+|m+|o+h+|h+u+h+)$/.test(w); }
  function stripFillers(ws, targetWords) {
    var keep = {};
    (targetWords || []).forEach(function (w) { keep[w] = 1; keep[w.replace(/[^a-z']/g, "")] = 1; });
    var out = [];
    for (var i = 0; i < ws.length; i++) {
      var w = ws[i];
      if (!w) continue;
      if (keep[w]) { out.push(w); continue; }      /* 목표 문장의 낱말은 그대로 */
      if (isFillerWord(w)) continue;                /* 감탄사·망설임은 버린다 */
      out.push(w);
    }
    return out.length ? out : ws;
  }

  /* 자주 붙여 읽는 축약말 (going to → gonna) 와 줄임말(STT가 I'm ↔ I am, don't ↔ do not 로 적는 차이) */
  var WEAK_FORMS = {
    gonna: "going to", wanna: "want to", gotta: "got to", kinda: "kind of",
    sorta: "sort of", outta: "out of", lemme: "let me", gimme: "give me", cuz: "because"
  };
  var CONTRACTIONS = {
    "don't": "do not", "doesn't": "does not", "didn't": "did not", "can't": "can not", "cannot": "can not",
    "won't": "will not", "isn't": "is not", "aren't": "are not", "wasn't": "was not", "weren't": "were not",
    "haven't": "have not", "hasn't": "has not", "hadn't": "had not", "wouldn't": "would not",
    "couldn't": "could not", "shouldn't": "should not", "mustn't": "must not",
    "i'm": "i am", "i'll": "i will", "i've": "i have", "i'd": "i would",
    "you're": "you are", "you'll": "you will", "you've": "you have", "you'd": "you would",
    "we're": "we are", "we'll": "we will", "we've": "we have", "we'd": "we would",
    "they're": "they are", "they'll": "they will", "they've": "they have", "they'd": "they would",
    "he's": "he is", "she's": "she is", "it's": "it is", "that's": "that is", "there's": "there is",
    "what's": "what is", "who's": "who is", "where's": "where is", "let's": "let us",
    "he'll": "he will", "she'll": "she will", "it'll": "it will", "that'll": "that will"
  };
  function expandWeak(ws) {
    var out = [];
    for (var i = 0; i < ws.length; i++) {
      var w = ws[i];
      if (CONTRACTIONS[w]) out = out.concat(CONTRACTIONS[w].split(" "));
      else if (WEAK_FORMS[w]) out = out.concat(WEAK_FORMS[w].split(" "));
      else out.push(w);
    }
    return out;
  }
  /* th 로 시작하는 단어는 'ㄷ/ㅅ'으로 들려도 같은 소리로 본다 (think → tink/sink) */
  function prWithTh(t, tk, sk) {
    var best = ratio(tk, sk);
    if (/^th/.test(t) && tk.charAt(0) === "S") best = Math.max(best, ratio("T" + tk.slice(1), sk));
    if (/^th/.test(t) && tk === sk) best = 1;
    return best;
  }

  /* ---------- 끝소리 보호 ---------- */
  /* 끝소리 자음 기호 → 학생에게 보여 줄 이름 */
  var FINAL_LABEL = {
    K: "ㅋ(k)", T: "ㄷ/ㅌ(t·d)", P: "ㅂ/ㅍ(p·b)", S: "ㅅ(s·z)", J: "ㅈ(j)",
    M: "ㅁ(m)", N: "ㄴ(n)", R: "ㄹ(l·r)", G: "ㅇ(ng)", H: "ㅎ(h)"
  };
  /* 흘려도 같은 단어로 봐 주는 약한 끝소리(-s·-ed·-t·-d 등) */
  var WEAK_FINAL = "STDZ";
  function endsVowel(key) { return !!key && isVowelSym(key.charAt(key.length - 1)); }
  /* 목표 단어의 끝 자음이 통째로 사라져 모음으로 끝나 버린 경우 (academic → academy) */
  function lostFinalConsonant(t, s) {
    if (!t || !s || t.length < 5) return null;
    var tk = phonKey(t), sk = phonKey(s);
    if (!tk || !sk) return null;
    var last = tk.charAt(tk.length - 1);
    if (isVowelSym(last) || !FINAL_LABEL[last]) return null;
    return endsVowel(sk) ? last : null;
  }
  /* 목표는 모음으로 끝나는데 다른 단어의 끝 자음이 덧붙어 들린 경우 (economy → economic) */
  function extraFinalConsonant(t, s) {
    if (!t || !s || t.length < 5) return null;
    var tk = phonKey(t), sk = phonKey(s);
    if (!tk || !sk || tk.length >= sk.length) return null;
    if (!endsVowel(tk) || endsVowel(sk)) return null;
    var last = sk.charAt(sk.length - 1);
    if (WEAK_FINAL.indexOf(last) >= 0 || !FINAL_LABEL[last]) return null;
    return last;
  }
  /* 짧은 쪽이 긴 쪽에서 순서대로 뽑아낼 수 있는지 */
  function isSubsequence(short, long) {
    var i = 0;
    for (var j = 0; j < long.length && i < short.length; j++) if (long.charAt(j) === short.charAt(i)) i++;
    return i === short.length;
  }
  /* 복수형·3인칭·진행형 같은 단순 변화형만 꼬리 차이로 인정 */
  function simpleInflection(t, s) {
    var pairs = [[t, s], [s, t]];
    for (var i = 0; i < pairs.length; i++) {
      var base = pairs[i][0], infl = pairs[i][1];
      if (infl === base + "s" || infl === base + "es") return true;
      if (base.length > 1 && base.charAt(base.length - 1) === "y" && infl === base.slice(0, -1) + "ies") return true;
      if (infl === base + "ing" || infl === base + "ed") return true;
      if (base.length > 1 && base.charAt(base.length - 1) === "e" && (infl === base.slice(0, -1) + "ing" || infl === base + "d")) return true;
    }
    return false;
  }

  /* ---------- 단어 하나 비교 ---------- */
  /* 점수: 1에 가까울수록 같은 소리 */
  function wordSim(target, said) {
    var t = letters(target), s = letters(said);
    if (!t || !s) return 0;
    if (t === s) return 1;
    var lr = ratio(t, s);
    var tk = phonKey(t), sk = phonKey(s);
    var pr = ratio(tk, sk);
    var best = Math.max(lr * 0.96, pr);
    if (skeleton(tk) && skeleton(tk) === skeleton(sk) && vowelCount(tk) === vowelCount(sk)) {
      best = Math.max(best, 0.6 + 0.2 * pr);
    }
    return best;
  }
  /* 단어 통과 판정 (한국인 발음·STT 오인식을 너그럽게, 완전히 다른 단어는 거절) */
  function wordPass(target, said) {
    var t = letters(target), s = letters(said);
    if (!t || !s) return false;
    if (t === s) return true;
    var tc = t.replace(/'/g, ""), sc = s.replace(/'/g, "");
    if (tc === sc) return true;
    /* 'affords' / 'making' 처럼 단순 변화형만 꼬리 차이로 인정 (앞글자만 같다고 통과시키지 않는다) */
    if (simpleInflection(t, s) || simpleInflection(tc, sc)) return true;
    /* 연음으로 앞/뒤에 소리가 붙은 경우: an apple → anapple, apple → appletree */
    if (t.length >= 5 && s.length >= 5 && t.length < s.length && s.slice(s.length - t.length) === t) return true;
    if (s.length >= 5 && t.length >= 5 && s.length < t.length && t.slice(t.length - s.length) === s) return true;
    var tk = phonKey(t), sk = phonKey(s);
    var pr = prWithTh(t, tk, sk), lr = ratio(tc, sc);
    var L = Math.max(tc.length, sc.length);
    var d = lev(tc, sc);
    /* ① 아주 비슷한 소리(발음기호 열쇠)·철자 (l/r, b/v/f/p, th/t/d/s, 모음 혼동 등은 phonKey에서 이미 묶음) */
    if (pr >= 0.78 || lr >= 0.8) return true;
    /* ② 철자 편집거리: 짧은 단어 1글자, 5~7글자 1~2글자, 8글자 이상 2~3글자 차이까지 통과 */
    if (L <= 2) { if (d === 0) return true; }
    else if (L <= 4) { if (d <= 1) return true; }
    else if (L <= 7) { if (d <= 2) return true; }
    else { if (d <= 3) return true; }
    /* ③ 한두 글자 흘린 축약 (probably → probly, chocolate → choclate). 순서는 그대로여야 한다 */
    if (sc.length >= 3 && sc.length <= tc.length && isSubsequence(sc, tc)) {
      var gone = tc.length - sc.length;
      if (gone === 1 || (gone === 2 && tc.length >= 6)) return true;
    }
    var kt = skeleton(tk), ks = skeleton(sk);
    /* ④ 소리 열쇠 뼈대가 같고 모음 개수가 1개 이하로 다르면 */
    if (kt && ks && kt === ks && Math.abs(vowelCount(tk) - vowelCount(sk)) <= 1 && pr >= 0.62) return true;
    /* ⑤ 끝 자음(-t/-d/-k/-p/-g/-s 등)이 약하게 씹혀 사라진 경우: 자음 뼈대가 같으면 통과 (academic → academy) */
    if (t.length >= 5 && kt && ks && endsVowel(sk) && !endsVowel(tk) && kt.slice(0, -1) === ks && pr >= 0.6) return true;
    return false;
  }

  /* ---------- 단어 말하기: 인식문 안에서 가장 잘 맞는 조각 찾기 ---------- */
  function windowJoin(ws, from, len) {
    return ws.slice(from, from + len).join("");
  }
  function bestWordMatch(target, said) {
    var t = letters(target);
    var ws = expandWeak(wordsOf(said));
    if (!t || !ws.length) return { ok: false, sim: 0, at: "", spans: [] };
    var tparts = t.replace(/'/g, "").split(" ");
    var best = { ok: false, sim: 0, at: "", spans: [] };
    if (tparts.length === 1) {
      /* 낱말 하나: 한 단어 / 붙여 읽은 2~3단어 창(window) 비교 */
      for (var i = 0; i < ws.length; i++) {
        for (var len = 1; len <= 3 && i + len <= ws.length; len++) {
          var cand = windowJoin(ws, i, len);
          var sim = wordSim(t, cand);
          var pass = wordPass(t, cand);
          if (pass && !best.ok) best = { ok: true, sim: sim, at: cand, spans: [i, len] };
          else if (!best.ok && sim > best.sim) best = { ok: false, sim: sim, at: cand, spans: [i, len] };
          if (best.ok && len === 1) return best;
        }
      }
      return best;
    }
    /* 구동사 등 여러 낱말: 목표 낱말들이 차례로 나오는지 */
    var hit = 0, used = {}, spans = [];
    tparts.forEach(function (p) {
      for (var i = 0; i < ws.length; i++) {
        if (used[i]) continue;
        if (wordSim(p, ws[i]) >= 0.7 || wordPass(p, ws[i])) { used[i] = 1; hit++; spans.push(i); break; }
      }
    });
    var cov = hit / tparts.length;
    var joinedSim = wordSim(t.replace(/ /g, ""), ws.join(""));
    return { ok: cov >= 0.7 || joinedSim >= 0.85, sim: Math.max(cov, joinedSim), at: ws.join(" "), spans: spans };
  }
  function scoreWord(target, said) { return bestWordMatch(target, said); }
  function wordMatch(target, said) { return bestWordMatch(target, said).ok; }

  /* ---------- 예문 ---------- */
  var FUNC = ("a an the to of in on at and or but is are was were be been am do does did " +
    "it its that this these those his her their my your our me him them us as so if for " +
    "with by from have has had will would can could should not there he she they we i you " +
    "than then into over under about after before when while what who how very just also").split(" ");
  var FUNC_SET = {};
  FUNC.forEach(function (w) { FUNC_SET[w] = 1; });
  function isContent(w) { return w.length > 1 && !FUNC_SET[w]; }

  function sentenceCheck(target, said, focusWord) {
    var tw = expandWeak(wordsOf(target)), sw = stripFillers(expandWeak(wordsOf(said)), tw);
    var res = { ok: false, ratio: 0, total: 0, hit: 0, matched: [], missed: [], focusOk: true, said: sw.join(" ") };
    if (!tw.length || !sw.length) return res;
    /* 목표 문장을 공백 없이 붙인 소리와 인식문을 비교 (연음 대응) */
    var flatSim = wordSim(tw.join(""), sw.join(""));
    /* 내용어 커버리지 — 관사·전치사·약한 기능어는 빠져도 실점하지 않는다 */
    var content = tw.filter(isContent);
    if (!content.length) content = tw.slice();
    var fw = focusWord ? letters(focusWord) : "";
    var used = {};
    content.forEach(function (w) {
      var found = false;
      for (var i = 0; i < sw.length && !found; i++) {
        for (var len = 1; len <= 3 && i + len <= sw.length; len++) {
          var cand = windowJoin(sw, i, len);
          var sim = wordSim(w, cand);
          if (wordPass(w, cand) || sim >= 0.66 || (w.length >= 3 && cand.length > w.length && cand.indexOf(w) >= 0)) {
            found = true;
            for (var q = i; q < i + len; q++) used[q] = 1;
            break;
          }
        }
      }
      if (!found && w.length >= 4 && sw.join("").indexOf(w) >= 0) found = true;
      if (found) res.matched.push(w); else res.missed.push(w);
    });
    res.total = content.length;
    res.hit = res.matched.length;
    res.ratio = content.length ? res.matched.length / content.length : 0;
    /* 핵심 단어(오늘의 단어)가 들렸는지 */
    if (fw) {
      var parts = fw.split(" ");
      res.focusOk = parts.every(function (p) {
        for (var i = 0; i < sw.length; i++) {
          for (var len = 1; len <= 3 && i + len <= sw.length; len++) {
            var cand = windowJoin(sw, i, len);
            if (wordPass(p, cand) || wordSim(p, cand) >= 0.66 || (p.length >= 3 && cand.indexOf(p) >= 0)) return true;
          }
        }
        /* 붙여 읽은 문장 전체에서 찾기 */
        return wordSim(p, sw.join("")) >= 0.72 || (p.length >= 4 && sw.join("").indexOf(p) >= 0);
      });
    }
    /* 예문 읽기는 단어 말하기보다 훨씬 너그럽게: 조금 더듬거나 관사·전치사를 흘려도 통과
       (한 단계 완화: 3낱말 이하 0.5, 그보다 길면 0.58 — 핵심 단어만 들리면 통과) */
    var need = res.total <= 3 ? 0.5 : 0.58;
    res.ok = res.total === 0 ? false : (res.focusOk && (res.ratio >= need || flatSim >= 0.74));
    return res;
  }
  function sentenceMatch(target, said, focusWord) { return sentenceCheck(target, said, focusWord).ok; }

  /* ---------- IPA 도우미 ---------- */
  function ipaOf(word) {
    var m = global.IPA_MAP;
    if (!m) return "";
    var w = String(word || "").toLowerCase().replace(/[’']/g, "'").trim();
    if (m[w]) return m[w];
    if (w.indexOf(" ") >= 0) {
      var ps = w.split(/\s+/).map(function (p) { return m[p] || ipaOf(p); });
      if (ps.every(Boolean)) return ps.join(" ");
    }
    return "";
  }
  var IPA_VOWELS = "ɑæʌɔaɪɛeiɪouʊəɚɜɝɐɒɞɘɨʉɯɵøœɶɤ";
  function isIpaVowel(ch) { return IPA_VOWELS.indexOf(ch) >= 0; }
  /* IPA를 음절로 나눈다: ['ə','ˈfɔːrd'] */
  function ipaSyllables(ipa) {
    var s = String(ipa || "").replace(/[\[\]]/g, "");
    if (!s) return [];
    var syls = [], cur = "", nucleusSeen = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === " ") { if (cur) { syls.push(cur); cur = ""; nucleusSeen = false; } continue; }
      if (ch === "ˈ" || ch === "ˌ") {
        if (nucleusSeen && cur) { syls.push(cur); cur = ""; nucleusSeen = false; }
        cur += ch;
        continue;
      }
      if (isIpaVowel(ch)) {
        if (nucleusSeen && cur) { syls.push(cur); cur = ""; }
        cur += ch;
        nucleusSeen = true;
        continue;
      }
      if (ch === "ː" || ch === "ˑ") { cur += ch; continue; }
      if (!nucleusSeen) { cur += ch; continue; }
      /* 자음이 하나 붙어 있는데 뒤에 모음이 오면 그 자음은 다음 음절 시작 */
      var rest = s.slice(i);
      var m = rest.match(/^[^ɑæʌɔaɪɛeiɪouʊəɚɜɝɐɒˈˌ ]*[ɑæʌɔaɪɛeiɪouʊəɚɜɝɐɒ]/);
      if (m) { syls.push(cur); cur = ""; nucleusSeen = false; i--; continue; }
      cur += ch;
    }
    if (cur) syls.push(cur);
    return syls;
  }
  var IPA_PHONES = ["tʃ","dʒ","eɪ","aɪ","oʊ","ɔɪ","aʊ","iː","uː","ɑː","ɔː","ɜː","ɝ","ɚ","θ","ð","ʃ","ʒ","ŋ","ə","ʌ","æ","ɛ","ɪ","ʊ","ɑ","ɔ","ɜ","r","l","m","n","f","v","s","z","p","b","t","d","k","ɡ","h","w","j","ː","ˈ","ˌ"];
  function ipaPhones(ipa) {
    var s = String(ipa || "").replace(/[\[\]]/g, "").replace(/ /g, "");
    var out = [], i = 0;
    while (i < s.length) {
      var hit = null;
      for (var k = 0; k < IPA_PHONES.length; k++) {
        var ph = IPA_PHONES[k];
        if (s.substr(i, ph.length) === ph) { hit = ph; break; }
      }
      if (hit) { if (hit !== "ˈ" && hit !== "ˌ" && hit !== "ː") out.push(hit); i += hit.length; }
      else i++;
    }
    return out;
  }
  var SOUND_NAME = { "f": "f", "v": "v", "θ": "th", "ð": "th", "r": "r", "l": "l", "ʒ": "z", "dʒ": "j", "ʃ": "sh", "ŋ": "ng",
    "iː": "긴 iː", "uː": "긴 uː", "ɔː": "긴 ɔː", "ɑː": "긴 ɑː", "ɜː": "r이 들어간 ɜːr", "ə": "약한 ə", "æ": "애", "ɛ": "에", "ʌ": "어" };
  var HARD_ORDER = ["f", "v", "θ", "ð", "r", "l", "ʒ", "dʒ", "ʃ", "ŋ", "iː", "uː", "ɔː", "ɜː", "æ"];
  function missingSounds(ipaT, ipaS) {
    var tp = ipaPhones(ipaT), sp = ipaPhones(ipaS), out = [];
    HARD_ORDER.forEach(function (ph) {
      var inSaid = sp.indexOf(ph) >= 0;
      if (ph === "r" && (sp.indexOf("ɚ") >= 0 || sp.indexOf("ɝ") >= 0 || sp.indexOf("ɜː") >= 0)) inSaid = true;
      if (tp.indexOf(ph) >= 0 && !inSaid && out.indexOf(ph) < 0) out.push(ph);
    });
    return out;
  }
  function stressIndex(ipa) {
    var syls = ipaSyllables(ipa);
    for (var i = 0; i < syls.length; i++) if (syls[i].indexOf("ˈ") >= 0) return i;
    return -1;
  }
  function syllableText(ipa) {
    var syls = ipaSyllables(ipa);
    if (!syls.length) return "";
    return syls.join("·");
  }

  /* ---------- 피드백 문구 ---------- */
  var KOR = { ordinal: ["첫", "두", "세", "네", "다섯", "여섯"] };
  function ord(i) { return (KOR.ordinal[i] || (i + 1)) + " 번째"; }

  function tipsForIpa(ipa, skip) {
    var tips = [], seen = {};
    function add(k, t) { if (!seen[k] && !(skip && skip[k])) { seen[k] = 1; tips.push(t); } }
    if (/θ|ð/.test(ipa)) add("th", "th는 혀끝을 윗니 사이로 살짝 내밀고 바람을 내보내요. 'ㅅ'이나 'ㄷ'이 아니에요.");
    if (/f/.test(ipa)) add("f", "f는 윗니로 아랫입술을 살짝 깨물고 바람을 길게 내보내요. 'ㅍ'보다 바람 소리가 나야 해요.");
    if (/v/.test(ipa)) add("v", "v는 f처럼 입술을 물고, 목을 울려 '브'와 'f' 사이 소리를 내요.");
    if (/r/.test(ipa)) add("r", "r은 혀끝을 입천장에 붙이지 말고 살짝 뒤로 말아 'ㄹ'과 '우' 사이로 내요.");
    if (/l/.test(ipa)) add("l", "l은 혀끝을 윗잇몸에 또박 붙여 'ㄹ' 소리를 내요.");
    if (/z|ʒ/.test(ipa)) add("z", "z는 'ㅈ'보다 목을 울려 '즈-' 하고 길게 내요.");
    if (/dʒ/.test(ipa)) add("j", "dʒ는 'ㅈ'보다 입술을 조금 내밀고 세게 '쥐'라고 해 보세요.");
    if (/ʃ/.test(ipa)) add("sh", "ʃ는 입술을 오므려 '쉬' 하고 내요.");
    if (/ŋ/.test(ipa)) add("ng", "ŋ는 끝에서 '응' 받침으로 닫아 주세요.");
    if (/iː|uː|ɑː|ɔː|ɜː/.test(ipa)) add("long", "ː 표시된 소리는 한국어보다 조금 길게 늘여 주세요.");
    return tips;
  }

  function finalSoundHint(target) {
    var k = skeleton(phonKey(target));
    if (!k) return "";
    var last = k.charAt(k.length - 1);
    var map = { P: "ㅂ/ㅍ (p·b·f)", T: "ㄷ/ㅌ (t·d)", K: "ㄱ/ㅋ (k·g)", S: "ㅅ/ㅈ (s·z)", M: "ㅁ (m)", N: "ㄴ (n)", G: "ㅇ (ng)", R: "ㄹ (l·r)" };
    return map[last] || "";
  }

  function diffMark(target, said) {
    /* 두 철자열에서 서로 다른 첫 구간을 표시 */
    var t = letters(target), s = letters(said);
    if (!t || !s) return "";
    var i = 0;
    while (i < t.length && i < s.length && t.charAt(i) === s.charAt(i)) i++;
    var tRest = t.slice(i), sRest = s.slice(i);
    var j = 0;
    while (j < tRest.length && j < sRest.length && tRest.charAt(tRest.length - 1 - j) === sRest.charAt(sRest.length - 1 - j)) j++;
    var tMid = tRest.slice(0, tRest.length - j), sMid = sRest.slice(0, sRest.length - j);
    return { same: t.slice(0, i), target: tMid, said: sMid, tail: t.slice(t.length - j) };
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* 단어 피드백: { ipa, syl, stress, tips[], diff } */
  function feedbackWord(target, said) {
    var ipa = ipaOf(target);
    var saidIpa = ipaOf(said);
    var dm = diffMark(target, said);
    var diffHtml = "", diffOk = false;
    if (dm && (dm.target || dm.said)) {
      diffOk = dm.same.length >= 2 && dm.target.length <= Math.max(3, Math.ceil(letters(target).length * 0.6));
      diffHtml = esc(dm.same) + "<b class='bad'>" + esc(dm.target || "∅") + "</b>" + esc(dm.tail);
    }
    var syls = ipaSyllables(ipa);
    var si = stressIndex(ipa);
    var lead = [], core = [], tail = [];
    var skip = {};

    /* 1) 인식된 말과의 차이에서 가장 눈에 띄는 것 */
    if (said) {
      var lostFs = lostFinalConsonant(letters(target), letters(said));
      if (lostFs) lead.push("끝소리 '" + FINAL_LABEL[lostFs] + " 소리가 빠졌어요. 마지막까지 또박또박 발음해 주세요.");
      var tK = phonKey(target), sK = phonKey(said);
      if (tK && sK && sK.length > tK.length && sK.indexOf(tK) === 0 && !lostFs) {
        lead.push("'" + said + "'처럼 더 길게 들렸어요. 끝을 살짝 끊어 '" + target + "'에서 멈춰 주세요.");
      } else if (tK && sK && tK.length > sK.length && tK.indexOf(sK) === 0) {
        lead.push("끝소리가 잘렸어요. '" + target + "'의 마지막 소리까지 꼭 내 주세요.");
      }
    }
    var SKEY = { "f": "f", "v": "v", "θ": "th", "ð": "th", "r": "r", "l": "l", "ʒ": "z", "dʒ": "j", "ʃ": "sh", "ŋ": "ng" };
    if (saidIpa && ipa) {
      var miss = missingSounds(ipa, saidIpa);
      miss.forEach(function (ph) {
        if (lead.length >= 2) return;
        if (!SKEY[ph]) return;            /* 모음 길이 등은 아래로 미룬다 */
        var mk = SKEY[ph];
        if (skip[mk]) return;
        skip[mk] = 1;
        var one = tipsForIpa(ph);
        lead.push("'" + (SOUND_NAME[ph] || ph) + "' 소리가 안 들렸어요. " + (one[0] || ""));
      });
    }

    /* 2) 이 단어에서 한국인이 가장 어려워하는 소리 하나 */
    var hard = tipsForIpa(ipa, skip);
    if (hard.length) core.push(hard[0]);

    /* 3) 첫 음절 약하게 / 강세 위치 */
    if (ipa && ipa.charAt(0) === "ə") core.push("첫 음절 'ə'는 힘 빼고 짧게 '어'처럼 넘겨요. 뒤에 오는 강세 음절만 또박또박!");
    if (si > 0 && syls[si]) tail.push("강세는 " + ord(si) + " 음절에 있어요. '" + syls[si].replace("ˈ", "") + "' 부분을 더 크고 길게 읽어 보세요.");

    /* 4) 그 밖의 맞춤 팁 (모음 길이·끝소리·음절 수) */
    if (saidIpa && ipa) {
      var miss2 = missingSounds(ipa, saidIpa);
      miss2.forEach(function (ph) {
        if (SKEY[ph]) return;
        var one = tipsForIpa(ph);
        if (one[0]) tail.push(one[0]);
      });
      if (!miss2.length && ipaPhones(ipa).length !== ipaPhones(saidIpa).length) {
        tail.push("소리 개수가 달라요. [" + ipa + "]를 한 음절씩 끊어서 따라 해 보세요.");
      }
    }
    if (said) {
      var tk = skeleton(phonKey(target)), sk2 = skeleton(phonKey(said));
      if (!lead.length && tk && sk2 && tk.charAt(tk.length - 1) !== sk2.charAt(sk2.length - 1)) {
        var fh = finalSoundHint(target);
        if (fh) tail.push("끝소리 '" + fh + "'를 꼭 닫아 주세요. 끝을 흘리면 다른 단어로 들려요.");
      }
      var fsy = syls.length, ssy = ipaSyllables(ipaOf(said)).length;
      if (saidIpa && ssy && fsy && ssy < fsy) tail.push("인식된 말이 " + ssy + "음절로 들렸어요. " + fsy + "음절로 끊어서 읽어 보세요.");
      var tSyl1 = syls[0] ? syls[0].replace(/[ˈˌ]/g, "") : "";
      var sSyl1 = ipaSyllables(saidIpa)[0] ? ipaSyllables(saidIpa)[0].replace(/[ˈˌ]/g, "") : "";
      if (tSyl1 && sSyl1 && tSyl1 !== sSyl1 && tSyl1.charAt(0) === "ə" && sSyl1.charAt(0) !== "ə") {
        tail.push("들은 말의 첫소리가 '" + sSyl1 + "'였어요. 시작을 '어-'로 아주 약하게 내 보세요.");
      }
    }

    var tips = lead.concat(core, tail);
    tips = tips.filter(function (t, i, a) { return a.indexOf(t) === i; });
    if (!tips.length) tips.push("또박또박 한 음절씩, 끝소리까지 또렷하게 읽어 보세요.");
    return {
      kind: "word", target: target, said: said, ipa: ipa, saidIpa: saidIpa,
      syl: syllableText(ipa), stress: si, diffHtml: diffHtml, diffOk: diffOk, tips: tips.slice(0, 3)
    };
  }

  function feedbackSentence(target, said, focusWord) {
    var chk = sentenceCheck(target, said, focusWord);
    var fw = focusWord ? letters(focusWord) : "";
    var tips = [];
    var missedHtml = chk.missed.slice(0, 4).map(function (w) {
      var ip = ipaOf(w);
      return "<span class='miss'>" + esc(w) + (ip ? " <i>[" + esc(ip) + "]</i>" : "") + "</span>";
    }).join(" ");
    if (fw && !chk.focusOk) {
      var ip = ipaOf(fw);
      tips.push("오늘의 단어 '" + fw + "'" + (ip ? " [" + ip + "]" : "") + "가 안 들렸어요. 이 단어만 따로 또박또박 읽고 다시 해 보세요.");
    }
    if (chk.missed.length) {
      var tw0 = wordsOf(target);
      var pair = "";
      chk.missed.some(function (w) {
        var i = tw0.indexOf(w);
        if (i >= 0 && tw0[i + 1]) { pair = w + " " + tw0[i + 1]; return true; }
        return false;
      });
      tips.push(pair
        ? "표시한 단어를 조금 크게 읽고, '" + pair + "'는 두 단어를 붙여서 이어 읽어 보세요."
        : "표시한 단어를 조금 크게, 또박또박 읽어 주세요.");
    }
    tips.push("연음은 좋아요! 단어 끝소리를 다음 단어 첫소리와 이어서 ('turn it off' → 터니럽) 읽으면 더 잘 들려요.");
    if (/[.!?]$/.test(String(target))) tips.push("문장 끝은 살짝 내려서 마무리해 보세요.");
    return {
      kind: "sentence", target: target, said: said,
      ipa: fw ? ipaOf(fw) : "", syl: fw ? syllableText(ipaOf(fw)) : "",
      missed: chk.missed, missedHtml: missedHtml, ratio: chk.ratio, focusOk: chk.focusOk,
      tips: tips.slice(0, 3)
    };
  }

  global.SpeechCoach = {
    phonKey: phonKey, wordSim: wordSim, wordPass: wordPass, wordMatch: wordMatch,
    bestWordMatch: bestWordMatch, sentenceCheck: sentenceCheck, sentenceMatch: sentenceMatch,
    lostFinalConsonant: lostFinalConsonant,
    ipaOf: ipaOf, ipaSyllables: ipaSyllables, syllableText: syllableText, stressIndex: stressIndex,
    feedbackWord: feedbackWord, feedbackSentence: feedbackSentence, letters: letters
  };
})(typeof window !== "undefined" ? window : globalThis);
