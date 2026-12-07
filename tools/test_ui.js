/* 슈퍼보카 화면(UI) 테스트: jsdom 에서 실제 index.html 을 돌려
   발음기호 표시와 교정 피드백 박스가 뜨는지 확인한다.
   node tools/test_ui.js */
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

const dom = new JSDOM(html, { url: "https://superboca.test/", runScripts: "outside-only", pretendToBeVisual: true });
const w = dom.window;
const errors = [];
w.addEventListener("error", e => errors.push(String(e.message || e)));
w.console.error = (...a) => errors.push(a.join(" "));

/* 오디오/데이터 스텁 */
w.Audio = class { constructor(){ this.duration = 1; } play(){ return Promise.resolve(); } pause(){} addEventListener(){} removeEventListener(){} load(){} };
w.AUDIO_SPRITES = {};
w.GRAMMAR_DATA = w.GRAMMAR_DATA || {};
w.READING_DATA = w.READING_DATA || {};

function run(file) {
  try { w.eval(fs.readFileSync(path.join(root, file), "utf8")); }
  catch (e) { errors.push(file + ": " + e.message); }
}
["data.js", "ipa.js", "speech.js"].forEach(run);

/* 인라인 스크립트 (index.html 의 마지막 <script>) */
const inline = html.slice(html.lastIndexOf("<script>") + 8, html.lastIndexOf("</script>"));
try {
  w.eval(inline + "\n;window.__sb={state:state, go:go, renderWords:renderWords, listenDone:listenDone, openPop:openPop, renderTest:renderTest, wordPool:wordPool, V:V, activeTarget:activeTarget};");
} catch (e) { errors.push("inline: " + e.message); }
const SB = w.__sb;

let pass = 0, fail = 0;
const failures = [];
function ok(cond, name, extra) {
  if (cond) pass++; else { fail++; failures.push(name + (extra ? "  [" + extra + "]" : "")); }
}
const view = () => w.document.getElementById("view");

/* 1. 단어 학습 화면 */
try { SB.state.sound = false; SB.state.level = "m1"; SB.go("words"); } catch (e) { errors.push("go(words): " + e.message); }
const v1 = view().innerHTML;
ok(errors.length === 0, "스크립트 오류 없이 화면이 열림", errors.slice(0, 3).join(" | "));
ok(/class="ipa/.test(v1), "단어 화면에 발음기호(.ipa) 표시");
ok(/\[\S*[əɑæʌɔɪʊeˈ]/.test(v1.textContent || v1), "발음기호 대괄호 표기", (v1.match(/\[[^\]]{2,30}\]/) || [""])[0]);
ok(/음절|강세/.test(v1), "음절·강세 안내 표시");

/* afford 단어로 이동해서 확인 */
try {
  const st = SB.state;
  const pool = SB.wordPool(st.level);
  let i = pool.findIndex(x => x.word === "afford");
  if (i < 0) {
    // 오늘 세트에 없으면 'afford'가 들어 있는 단어장으로 바꾼다
    for (const lv of Object.keys(SB.V)) {
      if (SB.V[lv].some(x => x.word === "afford")) { st.level = lv; break; }
    }
    const pool2 = SB.wordPool(st.level);
    i = pool2.findIndex(x => x.word === "afford");
    if (i < 0) { st.convItem = SB.V[st.level].filter(x => x.word === "afford")[0]; }
    else st.pos = i;
  } else st.pos = i;
  st.mission = null; st.coach = null;
  SB.renderWords();
} catch (e) { errors.push("afford 이동: " + e.message); }
const v2 = view().innerHTML;
ok(v2.indexOf("əˈfɔːrd") >= 0, "afford 발음기호 [əˈfɔːrd] 노출", (v2.match(/\[[^\]]{2,20}\]/) || [""])[0]);

/* 2. 오답 피드백 박스 */
try { SB.listenDone(false, "effort", "word"); } catch (e) { errors.push("listenDone(false): " + e.message); }
const v3 = view().innerHTML;
const coach = view().querySelector(".coach");
ok(!!coach, "오답 시 교정 피드백 박스(.coach)가 뜬다");
const ct = coach ? coach.textContent : "";
ok(ct.indexOf("effort") >= 0, "들은 말(effort)을 보여 준다", ct.slice(0, 80));
ok(/f는|강세|첫 음절/.test(ct), "구체적 교정 팁 문구", ct.slice(0, 120));
ok(view().querySelectorAll(".coach li").length >= 1, "팁 목록 항목 존재");

/* 3. 정답이면 박스가 사라지고 읽기 횟수가 오른다 */
try { SB.listenDone(true, "afford", "word"); } catch (e) { errors.push("listenDone(true): " + e.message); }
ok(!view().querySelector(".coach"), "정답이면 피드백 박스가 사라진다");
ok(SB.state.mission.wordReads === 1, "정답이면 단어 읽기 1/3", String(SB.state.mission.wordReads));

/* 4. 예문 오답 피드백 */
try { SB.listenDone(false, "we cannot effort to move", "sentence"); } catch (e) { errors.push("문장 오답: " + e.message); }
const c4 = view().querySelector(".coach");
ok(!!c4, "예문 오답 시 피드백 박스");
ok(c4 && /안 들린 단어|오늘의 단어|연음/.test(c4.textContent), "예문 피드백 내용", c4 ? c4.textContent.slice(0, 100) : "");

/* 5. 단어 뜻 팝업에 발음기호 */
try { SB.openPop("afford"); } catch (e) { errors.push("openPop: " + e.message); }
const popIpa = w.document.getElementById("wpopIpa");
ok(popIpa && /əˈfɔːrd/.test(popIpa.textContent), "단어 팝업에 발음기호", popIpa ? popIpa.textContent : "없음");

/* 6. 시험 화면(뜻 고르기)에도 발음기호 */
try {
  SB.state.test = { items: [{ kind: "meaning", id: "m1_029", word: "afford", q: "afford", opts: ["~할 여유가 있다", "버리다", "사고", "계좌"], ans: 0 }], i: 0, correct: 0, wrong: [], answered: false, typed: "" };
  SB.renderTest();
} catch (e) { errors.push("renderTest: " + e.message); }
ok(/əˈfɔːrd/.test(view().textContent), "시험 카드에도 발음기호");

/* 7. 콘솔 오류 없음 */
ok(errors.length === 0, "실행 중 스크립트 오류 없음", errors.slice(0, 3).join(" | "));

console.log(`\nUI 통과 ${pass} · 실패 ${fail}`);
if (fail) { failures.forEach(f => console.log("  - " + f)); process.exit(1); }
