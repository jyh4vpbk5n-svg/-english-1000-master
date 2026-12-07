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
        out.push("eiy".indexOf(nx) >= 0 ? "S" : "K");
      } else if (ch === "g") {
        var nx2 = w.charAt(i + 1);
        out.push("eiy".indexOf(nx2) >= 0 ? "J" : "K");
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
    /* 마지막 묵음 e 흘리기: 'make' → M A K E → M A K */
    if (key.length > 2 && key.charAt(key.length - 1) === "E") {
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
  /* 단어 통과 판정 (한국인 발음 관대 기준) */
  function wordPass(target, said) {
    var t = letters(target), s = letters(said);
    if (!t || !s) return false;
    if (t === s) return true;
    /* 'affords' / 'afford' 처럼 꼬리만 다른 경우 */
    if (t.length >= 3 && s.length >= 3) {
      if (t.indexOf(s) === 0 || s.indexOf(t) === 0) return true;
    }
    /* 연음으로 앞/뒤에 소리가 붙은 경우: an apple → anapple, apple → appletree */
    if (t.length >= 5 && s.length >= 5 && t.length < s.length && s.slice(s.length - t.length) === t) return true;
    if (s.length >= 5 && t.length >= 5 && s.length < t.length && t.slice(t.length - s.length) === s) return true;
    var tk = phonKey(t), sk = phonKey(s);
    var pr = ratio(tk, sk), lr = ratio(t, s);
    if (pr >= 0.75 || lr >= 0.8) return true;
    var kt = skeleton(tk), ks = skeleton(sk);
    if (t.length >= 5 && kt && kt === ks && Math.abs(vowelCount(tk) - vowelCount(sk)) <= 1 && pr >= 0.55) return true;
    if (t.length <= 3) {
      /* 짧은 단어는 조금 더 엄격하게: 소리 열쇠가 같을 때만 */
      return tk === sk;
    }
    return false;
  }

  /* ---------- 단어 말하기: 인식문 안에서 가장 잘 맞는 조각 찾기 ---------- */
  function windowJoin(ws, from, len) {
    return ws.slice(from, from + len).join("");
  }
  function bestWordMatch(target, said) {
    var t = letters(target);
    var ws = wordsOf(said);
    if (!t || !ws.length) return { ok: false, sim: 0, at: "", spans: [] };
    var tparts = t.split(" ");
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
    var tw = wordsOf(target), sw = wordsOf(said);
    var res = { ok: false, ratio: 0, total: 0, hit: 0, matched: [], missed: [], focusOk: true, said: sw.join(" ") };
    if (!tw.length || !sw.length) return res;
    /* 목표 문장을 공백 없이 붙인 소리와 인식문을 비교 (연음 대응) */
    var flatSim = wordSim(tw.join(""), sw.join(""));
    /* 내용어 커버리지 */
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
          if (wordPass(w, cand) || sim >= 0.72) {
            found = true;
            for (var q = i; q < i + len; q++) used[q] = 1;
            break;
          }
        }
      }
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
            if (wordPass(p, cand) || wordSim(p, cand) >= 0.72) return true;
          }
        }
        /* 붙여 읽은 문장 전체에서 찾기 */
        return wordSim(p, sw.join("")) >= 0.8;
      });
    }
    var need = res.total <= 3 ? 0.6 : 0.65;
    res.ok = res.total === 0 ? false : (res.focusOk && (res.ratio >= need || flatSim >= 0.82));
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
    var tips = [];
    var dm = diffMark(target, said);
    var diffHtml = "", diffOk = false;
    if (dm && (dm.target || dm.said)) {
      diffOk = dm.same.length >= 2 && dm.target.length <= Math.max(3, Math.ceil(letters(target).length * 0.6));
      diffHtml = esc(dm.same) + "<b class='bad'>" + esc(dm.target || "∅") + "</b>" + esc(dm.tail);
    }
    var skip = {};
    var sSyl = ipaSyllables(ipa).length, saidSyl = ipaSyllables(ipaOf(said)).length;
    var si = stressIndex(ipa);
    if (si > 0) tips.push("강세는 " + ord(si) + " 음절에 있어요. '" + ipaSyllables(ipa)[si].replace("ˈ", "") + "' 부분을 더 크고 길게 읽어 보세요.");
    if (ipa && ipa.charAt(0) === "ə") tips.push("첫 음절 'ə'는 힘 빼고 짧게 '어'처럼 넘겨요. 뒤에 오는 강세 음절만 또박또박!");
    /* 들린 소리와 비교해 빠진 소리를 먼저 짚어 준다 */
    if (saidIpa && ipa) {
      var miss = missingSounds(ipa, saidIpa);
      var SKEY = { "f": "f", "v": "v", "θ": "th", "ð": "th", "r": "r", "l": "l", "ʒ": "z", "dʒ": "j", "ʃ": "sh", "ŋ": "ng" };
      miss.slice(0, 1).forEach(function (ph) {
        var nm = SOUND_NAME[ph] || ph;
        var mk = SKEY[ph] || "long";
        skip[mk] = 1;
        var one = tipsForIpa(ph);
        tips.push("'" + nm + "' 소리가 안 들렸어요. " + (one[0] || ""));
      });
      if (!miss.length && ipaPhones(ipa).length && ipaPhones(ipa).length !== ipaPhones(saidIpa).length) {
        tips.push("소리 개수가 달라요. [" + ipa + "] 를 한 음절씩 끊어서 따라 해 보세요.");
      }
    }
    tips = tips.concat(tipsForIpa(ipa, skip));
    /* 인식된 말과 비교해 생긴 팁 */
    var noFinalTip = false;
    if (said) {
      var tK = phonKey(target), sK = phonKey(said);
      if (tK && sK && sK.length > tK.length && sK.indexOf(tK) === 0) {
        tips.unshift("'" + said + "'처럼 더 길게 들렸어요. 끝을 살짝 끊어 '" + target + "'에서 멈춰 주세요.");
        noFinalTip = true;
      } else if (tK && sK && tK.length > sK.length && tK.indexOf(sK) === 0) {
        tips.unshift("끝소리가 잘렸어요. '" + target + "'의 마지막 소리까지 꼭 내 주세요.");
        noFinalTip = true;
      }
      var tk = skeleton(phonKey(target)), sk2 = skeleton(phonKey(said));
      if (!noFinalTip && tk && sk2 && tk.charAt(tk.length - 1) !== sk2.charAt(sk2.length - 1)) {
        var fh = finalSoundHint(target);
        if (fh) tips.push("끝소리 '" + fh + "'를 꼭 닫아 주세요. 끝을 흘리면 다른 단어로 들려요.");
      }
      var fsy = ipaSyllables(ipa).length, ssy = ipaSyllables(ipaOf(said)).length;
      if (ipaOf(said) && ssy && fsy && ssy < fsy) tips.push("인식된 말이 " + ssy + "음절로 들렸어요. " + fsy + "음절로 끊어서 (" + syllableText(ipa).replace(/ˈ/g, "") + ") 읽어 보세요.");
      var tSyl1 = ipaSyllables(ipa)[0] ? ipaSyllables(ipa)[0].replace(/[ˈˌ]/g, "") : "";
      if (tSyl1 && ipaOf(said)) {
        var sSyl1 = ipaSyllables(ipaOf(said))[0] ? ipaSyllables(ipaOf(said))[0].replace(/[ˈˌ]/g, "") : "";
        if (sSyl1 && tSyl1 !== sSyl1 && tSyl1.charAt(0) === "ə" && sSyl1.charAt(0) !== "ə") {
          tips.push("들은 말의 첫소리가 '" + sSyl1 + "'였어요. 시작을 '어-'로 아주 약하게 내 보세요.");
        }
      }
    }
    /* 같은 문구가 두 번 나오지 않게 */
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
    if (chk.missed.length) tips.push("표시한 단어를 조금 크게, 또박또박 읽어 주세요.");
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
    ipaOf: ipaOf, ipaSyllables: ipaSyllables, syllableText: syllableText, stressIndex: stressIndex,
    feedbackWord: feedbackWord, feedbackSentence: feedbackSentence, letters: letters
  };
})(typeof window !== "undefined" ? window : globalThis);
