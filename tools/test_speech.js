/* 슈퍼보카 음성인식 매칭 테스트
   node tools/test_speech.js
   - ipa.js / speech.js 를 읽어 실제 함수로 검증한다. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const sandbox = { console };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const f of ["ipa.js", "speech.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), sandbox, { filename: f });
}
const S = sandbox.SpeechCoach;
if (!S) { console.error("SpeechCoach 없음"); process.exit(1); }

let pass = 0, fail = 0;
const failures = [];
function ok(cond, name, extra) {
  if (cond) { pass++; }
  else { fail++; failures.push(name + (extra ? "  [" + extra + "]" : "")); }
}
function w(target, said, want, note) {
  const got = S.wordMatch(target, said);
  ok(got === want, `wordMatch("${target}", "${said}") → ${got} (기대 ${want})`, note || "");
}
function s(target, said, focus, want) {
  const got = S.sentenceMatch(target, said, focus);
  ok(got === want, `sentenceMatch("${target}" | "${said}") → ${got} (기대 ${want})`);
}

/* ---------- 1. afford: 핵심 사례 ---------- */
w("afford", "afford", true);
w("afford", "Afford.", true);
w("afford", "a ford", true);
w("afford", "aford", true);
w("afford", "uh ford", true);
w("afford", "a four d", true);
w("afford", "effort", true, "한국인 발음이 effort로 전사되는 흔한 경우");
w("afford", "offered", true);
w("afford", "afford it", true);
w("afford", "i cannot afford it", true);
w("afford", "a fort", true);
w("afford", "affords", true);

/* ---------- 2b. 끝소리 자음이 빠진 다른 단어는 불합격 ---------- */
w("academic", "academy", false, "끝 -k 소리 탈락 → 다른 단어");
w("academic", "academics", true, "단순 복수형은 통과");
w("academic", "academic", true);
w("economy", "economic", false, "끝 -k가 붙어 다른 단어");
w("economic", "economy", false, "끝 -k 소리 탈락");
w("nation", "national", false, "꼬리가 붙어 다른 단어(명사 vs 형용사)");
w("nat", "nation", false, "짧은 단어가 덧붙은 경우는 불합격");
w("clothes", "close", true, "끝소리 탈락 관대 기준 유지");
w("afford", "a ford", true, "끝자음 d가 살아 있으면 통과");
w("afford", "effort", true, "끝자음 t가 살아 있으면 통과");
w("afford", "afor", false, "끝자음 d가 빠지면 불합격");
w("make", "making", true, "-e로 끝나는 동사의 -ing");
w("probably", "probly", true, "줄여 말한 소리");
w("going to", "gonna", true, "붙여 읽은 축약");
w("want to", "wanna", true, "붙여 읽은 축약");

/* ---------- 2. afford: 완전 오답은 걸러야 한다 ---------- */
w("afford", "abandon", false);
w("afford", "apple", false);
w("afford", "zebra", false);
w("afford", "elephant", false);
w("afford", "the", false);
w("afford", "computer", false);

/* ---------- 3. 대표 단어: 한국인 혼동쌍 ---------- */
w("think", "sink", true, "th→ㅅ");
w("think", "tink", true, "th→ㄷ");
w("very", "berry", true, "b/v");
w("rice", "lice", true, "r/l");
w("light", "right", true, "l/r");
w("coffee", "copy", true, "f/p");
w("choose", "juice", true, "ch/j");
w("zoo", "jew", false, "z/j는 소리 열쇠가 달라 단어 하나로는 통과시키지 않음");
w("bed", "bad", false, "모음 구분이 완전히 무너지면 안 됨(짧은 단어)");
w("ship", "sheep", true, "장단모음 혼동");
w("full", "fool", true, "장단모음 혼동");
w("walk", "work", false, "다른 단어");
w("desert", "dessert", true);
w("accept", "except", true);
w("quite", "quiet", true);
w("adapt", "adopt", true, "ʌ/ɑ 모음 혼동은 관대하게 인정");
w("affect", "effect", true);
w("live", "leave", true);
w("breathe", "breath", true, "유성/무성 혼동");
w("clothes", "close", true, "끝소리 탈락");

/* ---------- 4. 구동사 ---------- */
w("put up with", "put up with", true);
w("put up with", "put up wit", true);
w("put up with", "put up with it", true);
w("put up with", "put up", false);
w("look forward to", "look forward to", true);
w("look forward to", "looking forward to", true);
w("figure out", "figure it out", true);
w("get rid of", "get rid of", true);

/* ---------- 5. 예문: 정상 ---------- */
const S1 = "We cannot afford to move to a bigger apartment this year.";
s(S1, "we cannot afford to move to a bigger apartment this year", "afford", true);
s(S1, "We cannot afford to move to a bigger apartment this year.", "afford", true);

/* ---------- 6. 예문: 연음·약형 ---------- */
s(S1, "we can't afford to move to a bigger apartment this year", "afford", true);
s(S1, "wecannot affordtomove to a biggerapartment thisyear", "afford", true);
s(S1, "we cannot aford to move to a bigger apartment this year", "afford", true);
s(S1, "we cannot afford to move to a bigger apartment this year", "afford", true);
s(S1, "cannot afford move bigger apartment year", "afford", true, "관사·전치사 약하게 빠짐");
s(S1, "we cannot afford to move to the big apartment this year", "afford", true);

/* ---------- 7. 예문: 오답 ---------- */
s(S1, "we cannot afford", "afford", false, "앞부분만 읽음");
s(S1, "we cannot move to a bigger apartment this year", "afford", false, "핵심 단어 빠짐");
s(S1, "the weather is really nice today", "afford", false, "전혀 다른 문장");

/* ---------- 8. 예문: 연음 문장들 ---------- */
const S2 = "Please pick up the book on the desk.";
s(S2, "please pickap the book on the desk", "pick", true);
s(S2, "please pick up book desk", "pick", true);
const S3 = "Turn it off before you leave the room.";
s(S3, "turnitoff before you leave the room", "turn", true);
s(S3, "turn it off before you leave the room", "turn", true);
const S4 = "She ate an apple after lunch.";
s(S4, "she ate anapple after lunch", "apple", true);
s(S4, "she ate apple after lunch", "apple", true);
const S5 = "I want to go to the movies tonight.";
s(S5, "i wanna go to the movies tonight", "want", true);
s(S5, "i want go movies tonight", "want", true);

/* ---------- 9. 예문: 중간 감탄사·망설임은 무시 ---------- */
s(S1, "we cannot uh afford to move to a bigger apartment this year", "afford", true, "uh");
s(S1, "we cannot um afford to move to a bigger apartment this year", "afford", true, "um");
s(S1, "we cannot uhh afford umm to move to a bigger apartment this year", "afford", true, "늘인 감탄사(uuh·ummm)");
s(S1, "uh we cannot afford to move to a bigger apartment this year", "afford", true, "맨 앞 감탄사");
s(S1, "we cannot 에 afford 음 to move to a bigger apartment this year", "afford", true, "한국어 감탄사(에·음)");
s(S1, "we cannot 어어 afford 으음 to move to a bigger apartment this year", "afford", true, "한국어 늘인 감탄사");
s(S1, "we cannot erm afford hmm to move to a bigger apartment this year", "afford", true, "erm·hmm");
const S6 = "I like this song so much.";
s(S6, "i like this song so much", "like", true, "감탄사로 오인하면 안 되는 like");
s(S6, "i like this song so much", "song", true);

/* ---------- 10. 예문: 조금 뭉개진 한국인 발음도 통과 ---------- */
s(S1, "we cannot afford move bigger apartment year", "afford", true, "기능어·약한 소리 흘림");
s(S1, "we can not afford to move to a bigger apartment this year", "afford", true, "cannot → can not");
s(S1, "we cannot afort to move to a bigger apartment this year", "afford", true, "f/th 혼동");
s(S1, "we cannot afford to move to a big apartment this year", "afford", true, "bigger → big");
s(S1, "we cannot afford to move bigger apartment", "afford", true, "내용어 60%대");
s(S1, "we cannot afford to move", "afford", false, "너무 짧게 읽음(60% 미만)");

/* ---------- 11. IPA 데이터 ---------- */
function ipa(word, want) {
  const got = S.ipaOf(word);
  ok(got === want, `ipaOf("${word}") → ${got} (기대 ${want})`);
}
ipa("afford", "əˈfɔːrd");
ipa("effort", "ˈɛfɚt");
ipa("abandon", "əˈbændən");
ok(S.ipaOf("busan") === "ˈbusɑːn", "ipaOf: 수동 보정 단어(Busan)");
ok(S.ipaSyllables("əˈfɔːrd").length === 2, "음절 나누기 afford → 2", JSON.stringify(S.ipaSyllables("əˈfɔːrd")));
ok(S.stressIndex("əˈfɔːrd") === 1, "강세 위치 afford → 2번째", String(S.stressIndex("əˈfɔːrd")));
ok(S.syllableText("əˈfɔːrd") === "ə·ˈfɔːrd", "음절 표시", S.syllableText("əˈfɔːrd"));

/* ---------- 12. 피드백 ---------- */
const fb = S.feedbackWord("afford", "effort");
ok(fb.tips.length > 0 && fb.tips.length <= 3, "단어 피드백 팁 1~3개");
ok(fb.tips.join(" ").indexOf("f") >= 0 || fb.tips.join(" ").indexOf("강세") >= 0, "단어 피드백 내용", fb.tips.join(" | "));
const fbLong = S.feedbackWord("accelerate", "accelerator");
ok(fbLong.tips[0].indexOf("더 길게") >= 0, "더 길게 들린 경우 팁", fbLong.tips[0]);
const fbCut = S.feedbackWord("afford", "afor");
ok(fbCut.tips[0].indexOf("잘렸") >= 0, "끝소리 잘린 경우 팁", fbCut.tips[0]);
const fs1 = S.feedbackSentence(S1, "we cannot effort to move bigger apartment year", "afford");
ok(fs1.tips.length > 0, "예문 피드백 팁 있음");

/* ---------- 13. IPA 전수 검증 ---------- */
const data = (() => {
  const src = fs.readFileSync(path.join(root, "data.js"), "utf8");
  const i = src.indexOf("window.VOCAB_DATA");
  let body = src.slice(src.indexOf("=", i) + 1).trim().replace(/;$/, "");
  return JSON.parse(body);
})();
let missing = [], emptyStress = [];
for (const lv of Object.keys(data)) {
  for (const it of data[lv]) {
    const v = S.ipaOf(it.word);
    if (!v) missing.push(it.word);
    else if (lv && "ˈ".indexOf("x") < 0 && v.indexOf("ˈ") < 0 && it.word.split(" ").length === 1 && v !== "ə" && v !== "ðə") emptyStress.push(it.word);
  }
}
ok(missing.length === 0, `전체 단어 IPA 누락 0 (누락 ${missing.length})`, missing.slice(0, 8).join(","));
ok(emptyStress.length === 0, `전체 단어 강세 표시 누락 0 (누락 ${emptyStress.length})`, emptyStress.slice(0, 8).join(","));

console.log(`\n통과 ${pass} · 실패 ${fail}`);
if (fail) { console.log("\n실패 목록:"); failures.forEach(f => console.log("  - " + f)); process.exit(1); }
