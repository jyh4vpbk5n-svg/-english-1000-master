/* 슈퍼보카 반복·천천히·날짜별 전체 듣기 테스트
   node tools/test_repeat.js
   - 실제 index.html 의 인라인 스크립트를 jsdom 에서 돌려 버튼과 재생 순서를 확인한다.
   - Audio 를 가짜로 바꿔 재생이 곧바로 끝나게 하고, 쉼(간격) 타이머는 진짜 시간으로 잰다. */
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

class FakeAudio {
  constructor(src) {
    this.src = src || "";
    this.readyState = 1;
    this._ct = 0;
    this._l = {};
    this.preload = "";
    this.playbackRate = 1;
    this.duration = 1;
    this.paused = true;
    this.volume = 1;
  }
  get currentTime() { return this._ct; }
  set currentTime(v) {
    this._ct = v;
    const ls = this._l.seeked || [];
    this._l.seeked = [];
    ls.forEach(fn => fn());
  }
  addEventListener(ev, fn) { (this._l[ev] = this._l[ev] || []).push(fn); }
  removeEventListener() {}
  load() {}
  play() {
    this.paused = false;
    setTimeout(() => { this._ct = 99999; }, 4);
    return Promise.resolve();
  }
  pause() { this.paused = true; }
}
w.Audio = FakeAudio;
w.scrollTo = function () {};
w.AUDIO_SPRITES = {};
w.GRAMMAR_DATA = w.GRAMMAR_DATA || {};
w.READING_DATA = w.READING_DATA || {};

function run(file) {
  try { w.eval(fs.readFileSync(path.join(root, file), "utf8")); }
  catch (e) { errors.push(file + ": " + e.message); }
}
["data.js", "conv.js", "ipa.js", "speech.js", "grammar.js", "reading.js"].forEach(run);

const inline = html.slice(html.lastIndexOf("<script>") + 8, html.lastIndexOf("</script>"));
try {
  w.eval(inline + "\n;window.__sb={state:state, go:go, renderWords:renderWords, renderConv:renderConv, renderRecords:renderRecords, renderReview:renderReview, gotoPage:gotoPage, startReview:startReview, wordPool:wordPool, V:V, activeTarget:activeTarget, ls:ls, addDays:addDays, today:today, dayLog:dayLog, logStudied:logStudied, logWrong:logWrong, recWindowDates:recWindowDates, recOlderDates:recOlderDates, recPickDate:recPickDate, recPickTab:recPickTab, recPlayToggle:recPlayToggle, recLoopToggle:recLoopToggle, recSlowToggle:recSlowToggle, recModeSet:recModeSet, recJob:recJob, getPlayJob:function(){return playJob;}, recPlay:recPlay, stopPlayback:stopPlayback, nextWord:nextWord, nextConv:nextConv};");
} catch (e) { errors.push("inline: " + e.message); }
const SB = w.__sb;

let pass = 0, fail = 0;
const failures = [];
function ok(cond, name, extra) {
  if (cond) pass++; else { fail++; failures.push(name + (extra ? "  [" + extra + "]" : "")); }
}
const view = () => w.document.getElementById("view");
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const txt = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");

/* 재생 호출을 기록 */
const origPlayKey = w.playKey;
const calls = [];
w.playKey = function (key, rate, onDone) {
  calls.push([key, rate]);
  return origPlayKey(key, rate, onDone);
};

/* 스프라이트: 테스트에 쓸 항목만 넣는다 (없는 키는 건너뛰기 동작 확인용) */
function spriteFor(it) {
  w.AUDIO_SPRITES["w_" + it.id] = ["t.m4a", 0, 0.4];
  w.AUDIO_SPRITES["s_" + it.id] = ["t.m4a", 0.5, 0.5];
}

async function main() {
  /* ---------- 준비: 소리 켜기, 내신 m1 ---------- */
  SB.ls.set("app_sound", "on");
  SB.state.sound = true;
  SB.ls.set("app_level", "m1");
  SB.state.level = "m1";
  const pool = SB.wordPool("m1");
  pool.slice(0, 4).forEach(spriteFor);
  SB.state.pos = 0; SB.state.mission = null;
  SB.go("words");
  let it = SB.activeTarget();

  /* 1. 1장 단어·예문 카드: 두 줄 모두 🔊 · 🐢 천천히 · 🔁 반복 */
  let rows = Array.from(view().querySelectorAll(".listen.lrow"));
  ok(rows.length === 2, "1장 학습 카드에 듣기 줄 2개(단어·예문)", String(rows.length));
  ok(rows[0] && txt(rows[0].querySelector(".ltag")) === "단어" && txt(rows[1].querySelector(".ltag")) === "예문", "줄 이름표가 단어/예문", rows.map(r => txt(r.querySelector(".ltag"))).join(","));
  rows.forEach(function (r, k) {
    const btns = Array.from(r.querySelectorAll("button.sbtn"));
    const wantKey = (k === 0 ? "w_" : "s_") + it.id;
    ok(btns.length === 3, `줄 ${k + 1}에 버튼 3개 (${btns.map(txt).join(" | ")})`);
    ok(btns.some(b => txt(b).indexOf("🐢 천천히") >= 0), `줄 ${k + 1}에 🐢 천천히`);
    ok(btns.some(b => txt(b).indexOf("🔁 반복") >= 0), `줄 ${k + 1}에 🔁 반복`);
    ok(btns.every(b => (b.getAttribute("onclick") || "").indexOf(wantKey) >= 0), `줄 ${k + 1} 버튼이 ${wantKey} 대상`, btns.map(b => b.getAttribute("onclick")).join(" ; "));
  });
  /* 2. 단어 천천히 버튼: 표현/단어에도 0.75배로 재생 */
  calls.length = 0;
  let wordSlow = rows[0].querySelector(".slowbtn");
  w.eval(wordSlow.getAttribute("onclick"));
  ok(calls.length === 1 && calls[0][0] === "w_" + it.id && calls[0][1] === 0.75, "단어 🐢 천천히 → w_키 0.75배", JSON.stringify(calls));
  ok(wordSlow.textContent.indexOf("🐢") >= 0, "천천히 버튼에 🐢");

  /* 3. 예문 🔁 반복: 토글·반복 재생·천천히 반복·다른 버튼 정지 */
  calls.length = 0;
  const sKey = "s_" + it.id, wKey = "w_" + it.id;
  let repBtn = rows[1].querySelector(".repbtn");
  w.eval(repBtn.getAttribute("onclick"));
  ok(SB.getPlayJob() && SB.getPlayJob().kind === "loop" && SB.getPlayJob().key === sKey, "예문 🔁 반복 → loop job 시작");
  ok(txt(repBtn) === "⏹ 반복 중" && repBtn.classList.contains("on"), "반복 버튼이 ⏹ 반복 중으로 바뀜", txt(repBtn));
  ok(repBtn.getAttribute("aria-pressed") === "true", "aria-pressed=true");
  ok(calls.length === 1 && calls[0][0] === sKey && calls[0][1] === 1, "첫 재생은 예문 1배", JSON.stringify(calls));
  await wait(1750);
  ok(calls.length >= 2 && calls[1][0] === sKey && calls[1][1] === 1, "1.5초 뒤 같은 예문을 다시 재생(반복)", JSON.stringify(calls));
  const beforeSlow = calls.length;
  let sentSlow = rows[1].querySelector(".slowbtn");
  w.eval(sentSlow.getAttribute("onclick"));
  ok(SB.getPlayJob() && SB.getPlayJob().kind === "loop" && SB.getPlayJob().rate === 0.75, "반복 중 🐢 천천히 → 0.75배 반복으로 바뀜");
  ok(sentSlow.classList.contains("on") && txt(repBtn) === "⏹ 반복 중", "천천히 반복 표시(초록) + ⏹ 반복 중");
  ok(calls[calls.length - 1][1] === 0.75, "천천히 반복 재생 호출", JSON.stringify(calls.slice(-2)));
  await wait(1750);
  ok(calls.length > beforeSlow + 1 && calls[calls.length - 1][0] === sKey && calls[calls.length - 1][1] === 0.75, "천천히 반복이 계속됨", JSON.stringify(calls.slice(-2)));
  /* 다른 버튼(단어 🔊) → 반복 정지 */
  const wListen = rows[0].querySelector("button.sbtn");
  w.eval(wListen.getAttribute("onclick"));
  ok(!SB.getPlayJob(), "다른 버튼을 누르면 반복 정지");
  ok(txt(repBtn) === "🔁 반복" && !repBtn.classList.contains("on"), "반복 버튼 원래대로");

  /* 4. 🔁 다시 누르면 정지 */
  w.eval(repBtn.getAttribute("onclick"));
  ok(SB.getPlayJob() && SB.getPlayJob().key === sKey, "다시 반복 시작");
  w.eval(repBtn.getAttribute("onclick"));
  ok(!SB.getPlayJob(), "반복 버튼 한 번 더 누르면 정지");
  ok(txt(repBtn) === "🔁 반복", "정지 후 버튼 문구 되돌아옴");

  /* 5. 화면 이동 / 다음 단어 / 페이지 이동 때 정지 */
  w.eval(repBtn.getAttribute("onclick"));
  ok(SB.getPlayJob(), "1장에서 반복 시작(이동 전)");
  SB.state.mission.wordReads = 3; SB.state.mission.sentReads = 3; SB.state.mission.wordDone = true; SB.state.mission.sentDone = true;
  SB.gotoPage(3);
  ok(!SB.getPlayJob(), "페이지를 넘기면 반복 정지");
  ok(txt(view().querySelector(".repbtn")) === "🔁 반복", "3장 반복 버튼 기본 문구");

  /* 6. 2장·3장 모두 세 버튼 */
  SB.state.mission.pg = 2; SB.renderWords();
  let p2btns = Array.from(view().querySelectorAll(".listen button.sbtn"));
  ok(p2btns.length === 3 && p2btns.some(b => txt(b) === "🐢 천천히") && p2btns.some(b => txt(b).indexOf("반복") >= 0) && p2btns.some(b => txt(b).indexOf("다시 듣기") >= 0), "2장에 다시 듣기·천천히·반복", p2btns.map(txt).join("|"));
  SB.state.mission.pg = 3; SB.renderWords();
  let p3btns = Array.from(view().querySelectorAll(".listen button.sbtn"));
  ok(p3btns.length === 3 && p3btns.some(b => txt(b) === "🐢 천천히") && p3btns.some(b => txt(b).indexOf("반복") >= 0), "3장에 다시 듣기·천천히·반복", p3btns.map(txt).join("|"));
  w.eval(view().querySelector(".repbtn").getAttribute("onclick"));
  ok(SB.getPlayJob() && SB.getPlayJob().key === sKey, "3장 예문 반복 시작");
  SB.nextWord();
  ok(!SB.getPlayJob(), "다음 단어로 넘어가면 반복 정지");

  /* 7. 실생활 회화 카드(표현 카드)에도 표현·예문 천천히·반복 */
  SB.ls.set("track", "conv"); SB.ls.set("conv_lv", "a1");
  SB.go("home");
  wxTrackSwitch();
  const cit = w.eval("convPool('a1')[0]");
  spriteFor({ id: cit.id });
  SB.go("conv");
  const citem = w.eval("convPool('a1')[0]");
  rows = Array.from(view().querySelectorAll(".listen.lrow"));
  ok(rows.length === 2 && txt(rows[0].querySelector(".ltag")) === "표현" && txt(rows[1].querySelector(".ltag")) === "예문", "회화 표현 카드 듣기 줄 2개", rows.map(r => txt(r.querySelector(".ltag"))).join(","));
  ok(rows[0] && rows[0].querySelectorAll("button.sbtn").length === 3 && txt(rows[0].querySelector(".slowbtn")) === "🐢 천천히", "회화 표현 줄에 🐢 천천히·🔁 반복");
  calls.length = 0;
  w.eval(rows[0].querySelector(".slowbtn").getAttribute("onclick"));
  ok(calls.length === 1 && calls[0][0] === "w_" + citem.id && calls[0][1] === 0.75, "회화 표현 천천히 → w_키 0.75배", JSON.stringify(calls));
  w.eval(rows[0].querySelector(".repbtn").getAttribute("onclick"));
  ok(SB.getPlayJob() && SB.getPlayJob().key === "w_" + citem.id, "회화 표현 반복 시작");
  w.eval("stopPlayback()");
  SB.state.mission.pg = 2; SB.renderConv();
  let cp2 = Array.from(view().querySelectorAll(".listen button.sbtn"));
  ok(cp2.length === 3 && cp2.some(b => txt(b) === "🐢 천천히") && cp2.some(b => txt(b).indexOf("반복") >= 0), "회화 2장 표현 조립에도 천천히·반복", cp2.map(txt).join("|"));

  /* 8. 날짜별 기록: 최근 7일 칩 + 그 이전 기록 + 빈 날 안내 + 전체 듣기 */
  SB.go("home");
  SB.ls.set("track", "study");
  SB.state.level = "m1";
  const d0 = SB.today(), dm1 = SB.addDays(-1), dm2 = SB.addDays(-2), dm3 = SB.addDays(-3), dm7 = SB.addDays(-7), dm8 = SB.addDays(-8), dm29 = SB.addDays(-29), dm35 = SB.addDays(-35);
  const a = pool[0], b = pool[1], c = pool[2], e = pool[3];
  SB.ls.setJSON("log_" + d0, { s: {}, w: {} });
  SB.ls.setJSON("log_" + dm1, { s: { [a.id]: 1, [b.id]: 1 }, w: { [c.id]: 2 } });
  SB.ls.setJSON("log_" + dm2, { s: { [c.id]: 1 }, w: {} });
  SB.ls.setJSON("log_" + dm8, { s: { [e.id]: 1 }, w: {} });
  SB.ls.setJSON("log_" + dm35, { s: { [e.id]: 1 }, w: {} });
  SB.go("records");
  let week = Array.from(view().querySelectorAll(".recWindow .recDate"));
  ok(week.length === 30, "최근 30일(오늘 포함 30칸) 날짜 칩", String(week.length));
  ok(txt(week[0]).indexOf("오늘") >= 0 && txt(week[1]).indexOf("어제") >= 0 && txt(week[7]).indexOf(dm7.slice(5).replace("-", ".")) >= 0 && txt(week[29]).indexOf(dm29.slice(5).replace("-", ".")) >= 0, "칩 순서: 오늘 → 어제 → 7일 전 → 29일 전", week.slice(0, 3).map(txt).join(" / ") + " ... " + txt(week[29]));
  const w8 = week.find(e => txt(e).indexOf(dm8.slice(5).replace("-", ".")) >= 0);
  ok(!!w8 && txt(w8).indexOf("1개") >= 0, "30일 범위 안의 8일 전 칩에 기록 1개", w8 ? txt(w8) : "");
  const olderEls = Array.from(view().querySelectorAll(".recOlder .recDate"));
  ok(olderEls.length === 1 && txt(olderEls[0]).indexOf(dm35.slice(5).replace("-", ".")) >= 0, "30일이 넘은 기록은 그 이전 기록 칩으로 보임(35일 전)", olderEls.map(txt).join(" / "));
  ok(txt(view()).indexOf("최근 30일") >= 0, "화면 안내에 최근 30일(한 달) 표시");
  ok(!!SB.ls.get("log_" + dm35), "35일 전 기록도 localStorage에 그대로 보관");
  ok(!!SB.ls.getJSON("log_" + dm1).s[a.id], "어제 학습 기록 보관");
  ok(txt(view()).indexOf("이 날은 학습 기록이 없어요") >= 0 && !w.document.getElementById("recPlayBar"), "오늘(기록 없음): 안내 문구 + 듣기 버튼 없음");

  /* 8-1. 어제 날짜 선택 → 전체 듣기 바 */
  w.eval("recPickDate('" + dm1 + "')");
  ok(SB.state.recDate === dm1, "어제 날짜 선택");
  let bar = w.document.getElementById("recPlayBar");
  ok(!!bar, "어제 학습 목록 상단에 전체 듣기 바");
  ok(txt(w.document.getElementById("recPlayMain")) === "▶️ 전체 듣기", "전체 듣기 버튼", txt(w.document.getElementById("recPlayMain")));
  ok(txt(w.document.getElementById("recPlayLoop")) === "🔁 전체 반복", "전체 반복 버튼", txt(w.document.getElementById("recPlayLoop")));
  ok(txt(w.document.getElementById("recPlaySlow")) === "🐢 천천히", "🐢 천천히 토글 버튼", txt(w.document.getElementById("recPlaySlow")));
  ok(txt(w.document.getElementById("recModeBoth")) === "표현+예문" && txt(w.document.getElementById("recModeWord")) === "단어/표현만", "단어만/표현+예문 선택");
  let recRows = Array.from(view().querySelectorAll("#recList .recRow"));
  ok(recRows.length === 2, "어제 학습한 단어 2개", String(recRows.length));
  ok(recRows[0].querySelector(".recSlow") && txt(recRows[0].querySelector(".recSlow")) === "🐢 천천히", "기록 줄에도 🐢 천천히 버튼");
  /* 오답 탭에도 기록 */
  w.eval("recPickTab('w')");
  ok(Array.from(view().querySelectorAll("#recList .recRow")).length === 1 && SB.recJob() === null, "오답 탭: 오답 1개 표시");
  w.eval("recPickTab('s')");

  /* 8-2. ▶️ 전체 듣기 → 단어 → (0.7초) → 예문 → (1.2초) → 다음 단어 … */
  calls.length = 0;
  w.eval("recPlayToggle()");
  let job = SB.recJob();
  ok(!!job && job.kind === "list" && job.items.length === 2, "전체 듣기 시작(job list, 2항목)");
  ok(txt(w.document.getElementById("recPlayMain")) === "⏹ 멈춤", "재생 중 버튼이 ⏹ 멈춤으로 바뀜");
  ok(Array.from(view().querySelectorAll("#recList .recRow"))[0].classList.contains("playing"), "지금 읽는 첫 항목 하이라이트");
  ok(txt(w.document.getElementById("recPlayNow")).indexOf("1 / 2") >= 0 && txt(w.document.getElementById("recPlayNow")).indexOf(a.word) >= 0, "현재 1/2 와 단어 표시", txt(w.document.getElementById("recPlayNow")));
  await wait(80);
  ok(calls.length === 1 && calls[0][0] === "w_" + a.id && calls[0][1] === 1, "첫 소리: 어제 1번 단어", JSON.stringify(calls));
  await wait(820);   /* 0.7초 쉼 뒤 예문 */
  ok(calls.length === 2 && calls[1][0] === "s_" + a.id, "0.7초 뒤 같은 단어의 예문", JSON.stringify(calls));
  ok(txt(w.document.getElementById("recPlayNow")).indexOf("예문 읽는 중") >= 0, "상태 문구: 예문 읽는 중", txt(w.document.getElementById("recPlayNow")));
  await wait(1350);  /* 1.2초 쉼 뒤 다음 단어 */
  ok(calls.length === 3 && calls[2][0] === "w_" + b.id, "1.2초 뒤 다음 항목(2번 단어)", JSON.stringify(calls));
  ok(Array.from(view().querySelectorAll("#recList .recRow"))[1].classList.contains("playing"), "두 번째 항목 하이라이트로 이동");
  ok(txt(w.document.getElementById("recPlayNow")).indexOf("2 / 2") >= 0, "현재 2 / 2 표시", txt(w.document.getElementById("recPlayNow")));
  await wait(1350);
  ok(calls.length === 4 && calls[3][0] === "s_" + b.id, "2번 단어 예문까지 재생", JSON.stringify(calls));
  await wait(1950);  /* 마지막 예문 뒤 1.2초 → 종료 */
  ok(calls.length === 4 && SB.recJob() === null, "한 바퀴 끝나면 정지");
  ok(txt(w.document.getElementById("recPlayMain")) === "▶️ 전체 듣기", "끝나면 버튼 원래대로");
  ok(txt(w.document.getElementById("recPlayNow")).indexOf("전체 듣기 끝") >= 0, "완료 안내", txt(w.document.getElementById("recPlayNow")));
  ok(!view().querySelector(".recRow.playing"), "완료 후 하이라이트 제거");

  /* 8-3. 🐢 천천히 켜고 전체 듣기 → 0.75배 */
  calls.length = 0;
  w.eval("recSlowToggle()");
  ok(SB.recPlay.slow === true && txt(w.document.getElementById("recPlaySlow")) === "🐢 천천히 ✓" && w.document.getElementById("recPlaySlow").classList.contains("on"), "천천히 토글 켜짐 표시");
  ok(SB.ls.get("rec_play_slow") === "1", "천천히 설정 저장");
  w.eval("recPlayToggle()");
  await wait(80);
  ok(calls.length === 1 && calls[0][0] === "w_" + a.id && calls[0][1] === 0.75, "천천히 전체 듣기: 첫 단어 0.75배", JSON.stringify(calls));
  await wait(820);
  ok(calls.length === 2 && calls[1][0] === "s_" + a.id && calls[1][1] === 0.75, "천천히: 예문도 0.75배", JSON.stringify(calls));
  w.eval("recPlayToggle()");
  ok(SB.recJob() === null && txt(w.document.getElementById("recPlayMain")) === "▶️ 전체 듣기", "⏹ 멈춤 → 정지");
  w.eval("recSlowToggle()");
  ok(SB.recPlay.slow === false && txt(w.document.getElementById("recPlaySlow")) === "🐢 천천히", "천천히 토글 꺼짐");

  /* 기록 줄의 🔊·🐢 를 누르면 전체 듣기는 멈추고 그 항목만 재생 */
  w.eval("recPlayToggle()");
  await wait(80);
  const rSlow = view().querySelector("#recList .recRow .recSlow");
  w.eval(rSlow.getAttribute("onclick"));
  ok(!SB.recJob() && !view().querySelector(".recRow.playing"), "기록 줄 🐢 누르면 전체 듣기 정지 + 하이라이트 제거");
  ok(txt(w.document.getElementById("recPlayMain")) === "▶️ 전체 듣기" && txt(w.document.getElementById("recPlayNow")) === "", "전체 듣기 바 원래대로");

  /* 8-4. '단어/표현만' 모드 → 예문 없이 단어만 */
  calls.length = 0;
  w.eval("recModeSet('word')");
  ok(SB.recPlay.mode === "word" && w.document.getElementById("recModeWord").classList.contains("on"), "단어/표현만 모드 선택");
  w.eval("recPlayToggle()");
  await wait(80);
  ok(calls.length === 1 && calls[0][0] === "w_" + a.id, "단어만: 첫 단어", JSON.stringify(calls));
  await wait(1350);
  ok(calls.length === 2 && calls[1][0] === "w_" + b.id, "단어만: 예문 건너뛰고 다음 단어", JSON.stringify(calls));
  w.eval("recPlayToggle()");
  w.eval("recModeSet('both')");

  /* 8-5. 🔁 전체 반복 → 끝에 가면 처음으로 돌아가 계속 */
  calls.length = 0;
  w.eval("recLoopToggle()");
  ok(!!SB.recJob() && SB.recPlay.loop === true, "🔁 전체 반복 누르면 바로 반복 재생 시작");
  ok(txt(w.document.getElementById("recPlayLoop")) === "🔁 반복 중" && w.document.getElementById("recPlayLoop").classList.contains("on"), "전체 반복 켜짐 표시");
  await wait(4000);  /* (0.7+1.2)*2 + 마무리 ≈ 3.8초 → 한 바퀴 뒤 처음으로 */
  const wCalls = calls.filter(c => c[0].indexOf("w_") === 0).map(c => c[0]);
  ok(wCalls.length >= 3 && wCalls[0] === "w_" + a.id && wCalls[2] === "w_" + a.id, "한 바퀴 뒤 처음 항목으로 돌아가 반복", JSON.stringify(calls.map(c => c[0])));
  ok(!!SB.recJob(), "전체 반복 중에는 계속 재생 중");
  /* 화면 이동 시 정지 */
  SB.go("home");
  ok(SB.recJob() === null, "홈으로 가면 전체 반복 정지");
  ok(SB.recPlay.loop === true, "반복 설정은 남아 있음(다음에 다시 켤 수 있음)");
  SB.recPlay.loop = false;
  SB.go("records");
  w.eval("recPickDate('" + dm1 + "')");
  ok(SB.recJob() === null && txt(w.document.getElementById("recPlayLoop")) === "🔁 전체 반복", "다시 들어오면 반복 꺼진 상태");

  /* 8-6. 8일 전(그 이전 기록) 날짜: 처음부터 그 항목만 재생, 기록 없으면 바 숨김 */
  w.eval("recPickDate('" + dm8 + "')");
  let r8 = Array.from(view().querySelectorAll("#recList .recRow"));
  ok(r8.length === 1 && txt(r8[0].querySelector(".recWord")) === e.word, "8일 전 기록 선택 → 그날 항목 표시", txt(r8[0] || {}));
  calls.length = 0;
  w.eval("recPlayToggle()");
  await wait(80);
  ok(calls.length === 1 && calls[0][0] === "w_" + e.id, "8일 전 항목 재생", JSON.stringify(calls));
  w.eval("recPlayToggle()");
  w.eval("recPickDate('" + dm3 + "')");
  ok(txt(view()).indexOf("이 날은 학습 기록이 없어요") >= 0 && !w.document.getElementById("recPlayBar"), "기록 없는 날: 안내 + 버튼 숨김");
  ok(SB.ls.get("log_" + dm8) && SB.ls.get("log_" + dm35), "기록들 삭제되지 않음(8일·35일 전)");
  /* 30일이 넘은 35일 전 기록도 그 이전 기록 칩으로 고를 수 있다 */
  w.eval("recPickDate('" + dm35 + "')");
  const oc = view().querySelector(".recOlder .recDate.on");
  ok(SB.state.recDate === dm35 && view().querySelectorAll("#recList .recRow").length === 1 && !!oc, "35일 전 기록도 선택 가능(그 이전 기록 칩)", oc ? txt(oc) : "");

  /* 9. 필수 복습 퀴즈에도 천천히·반복 */
  w.eval("mustAdd('" + a.id + "'); go('review');");
  SB.startReview();
  ok(view().querySelectorAll(".listen.lrow .slowbtn").length === 1 && view().querySelectorAll(".listen.lrow .repbtn").length === 1, "필수 복습 퀴즈에도 🐢 천천히·🔁 반복");

  /* 10. 오류 없음 */
  ok(errors.length === 0, "실행 중 스크립트 오류 없음", errors.slice(0, 3).join(" | "));

  console.log(`\n반복·천천히·전체듣기 통과 ${pass} · 실패 ${fail}`);
  if (fail) failures.forEach(f => console.log("  - " + f));
  process.exit(fail ? 1 : 0);
}
function wxTrackSwitch() {
  /* 홈의 내신·회화 전환과 같은 일을 한다: track=conv 이면 회화로 */
  try { w.eval("typeof setTrack === 'function' ? setTrack('conv') : null"); } catch (e) {}
  SB.ls.set("track", "conv");
}
main().catch(e => { console.error(e, '| level=', SB && SB.state.level, 'track=', SB && SB.ls.get('track'), 'view=', SB && SB.state.view); process.exit(1); });
