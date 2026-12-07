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
["data.js", "conv.js", "ipa.js", "speech.js"].forEach(run);

/* 인라인 스크립트 (index.html 의 마지막 <script>) */
const inline = html.slice(html.lastIndexOf("<script>") + 8, html.lastIndexOf("</script>"));
try {
  w.eval(inline + "\n;window.__sb={state:state, go:go, renderWords:renderWords, listenDone:listenDone, openPop:openPop, renderTest:renderTest, wordPool:wordPool, V:V, activeTarget:activeTarget, renderShop:renderShop, pickItem:pickItem, avatarSvg:avatarSvg, ITEMS:ITEMS, SHOP:SHOP, SHOP_CATS:SHOP_CATS, ls:ls, AUTO_GAP_MS:AUTO_GAP_MS, itemFull:itemFull, coinBal:coinBal, tapTile:tapTile, popTile:popTile, setCursor:setCursor, insertFromBank:insertFromBank, moveInAnswer:moveInAnswer, ansCur:ansCur, renderConv:renderConv, newMission:newMission, clearMission:clearMission};");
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

/* 8. 예문 읽기 카드: 마이크 버튼 위 예문 박스 */
try { SB.state.level = "m1"; SB.go("words"); } catch (e) { errors.push("go(words)2: " + e.message); }
const exbox = view().querySelector(".exbox");
ok(!!exbox, "예문 읽기 카드에 예문 박스(.exbox)");
if (exbox){
  const en = exbox.querySelector(".exbox-en").textContent.trim();
  const ko = exbox.querySelector(".exbox-ko").textContent.trim();
  const it = SB.activeTarget();
  ok(en.replace(/\s+/g, " ").trim() === String(it.sentence).replace(/\s+/g, " ").trim(), "예문 박스에 현재 영어 예문", en);
  ok(ko === it.ko, "예문 박스에 한국어 해석", ko);
  const step = exbox.closest(".mstep");
  const mic = step && step.querySelector(".mic");
  ok(!!mic && step.innerHTML.indexOf("exbox") < step.innerHTML.indexOf("mic"), "예문 박스가 마이크 버튼 위에 있음");
  ok(!!exbox.querySelector(".tapw"), "예문 단어를 눌러 뜻을 볼 수 있음");
}

/* 9. 자동 읽기 간격 1초 */
ok(SB.AUTO_GAP_MS === 1000, "새 단어 자동 읽기: 단어 뒤 1초 쉼", String(SB.AUTO_GAP_MS));

/* 10. 상점 영한 표기 + 새 카테고리 */
const cats = SB.SHOP_CATS.map(function(c){ return c.k; });
["sport","instrument","gear"].forEach(function(k){ ok(cats.indexOf(k) >= 0, "상점 카테고리 있음: " + k); });
try { w.localStorage.clear(); SB.state.shopCat = "dress"; SB.go("shop"); } catch (e) { errors.push("go(shop): " + e.message); }
const shopDress = view().innerHTML;
ok(/Royal Blue Sequin Gown/.test(shopDress) && /로열 블루 스팽글 이브닝 가운/.test(shopDress), "드레스: 영한 병기 이름");
ok(!/Long Dress|long dress/.test(shopDress), "롱드레스 콩글리시 없음");
ok(/Shop · 꾸미기 상점/.test(shopDress), "상점 제목 영한 병기");
ok(/Shop ·/.test(shopDress) && /Dresses · 원피스/.test(shopDress), "카테고리 탭 영한 병기");

try { SB.state.shopCat = "instrument"; SB.renderShop(); } catch (e) { errors.push("shop instrument: " + e.message); }
const shopInstr = view().innerHTML;
ok(/Cello/.test(shopInstr) && /첼로/.test(shopInstr), "악기 카테고리: 첼로 영한 표기");
ok(/data-cat="instrument"/.test(shopInstr), "악기 미리보기에 악기 그림 표시");
try { SB.state.shopCat = "gear"; SB.renderShop(); } catch (e) { errors.push("shop gear: " + e.message); }
ok(/Road Bike/.test(view().innerHTML) && /로드 자전거/.test(view().innerHTML), "스포츠 장비: 로드 자전거 영한 표기");
try { SB.state.shopCat = "sport"; SB.renderShop(); } catch (e) { errors.push("shop sport: " + e.message); }
const shopSport = view().innerHTML;
ok(/Ski Suit/.test(shopSport) && /Swim Ring/.test(shopSport) && /Sportswear/.test(shopSport), "스포츠 의상 카테고리");

/* 11. 모든 아이템 영한 + 가격 사다리 */
let noEn = [], noKo = [];
Object.keys(SB.ITEMS).forEach(function(id){ const it = SB.ITEMS[id]; if (!it.en) noEn.push(id); if (!it.n) noKo.push(id); });
ok(noEn.length === 0, "모든 상점 아이템에 영어 이름", noEn.slice(0, 5).join(","));
ok(noKo.length === 0, "모든 상점 아이템에 한국어 이름", noKo.slice(0, 5).join(","));
["gown_royal","gown_pink","instr_cello","instr_piano","outfit_dinnerjacket"].forEach(function(id){
  ok(SB.ITEMS[id] && SB.ITEMS[id].p >= 10000, "럭셔리 가격대: " + id, SB.ITEMS[id] ? String(SB.ITEMS[id].p) : "없음");
});
["sport_tennis","sport_swim","instr_acoustic","instr_violin"].forEach(function(id){
  const p = SB.ITEMS[id] ? SB.ITEMS[id].p : -1;
  ok(p >= 1000 && p <= 3000, "데일리 가격대(1,000~3,000): " + id, String(p));
});
ok(SB.ITEMS.instr_flute.p <= 600, "입문 가격대: 플루트", String(SB.ITEMS.instr_flute.p));

/* 12. 착용하면 영어 감탄사 말풍선 */
try {
  SB.ls.set("coin", "99999");
  SB.ls.setJSON("look", {});
  SB.ls.setJSON("owned", {});
  SB.pickItem("gown_royal");
} catch (e) { errors.push("pickItem: " + e.message); }
const ex = w.document.getElementById("exclaim");
ok(!!ex, "감탄사 말풍선 요소");
ok(ex && ex.classList.contains("on"), "옷을 입으면 말풍선이 열림");
const exText = ex ? ex.textContent : "";
ok(/[A-Za-z]/.test(exText), "말풍선에 영어 감탄사", exText.slice(0, 40));
ok(/(So fancy|I love this|princess|stunning|fits me)/i.test(exText), "가운에 어울리는 감탄사", exText.slice(0, 60));
try { SB.pickItem("instr_cello"); } catch (e) { errors.push("pickItem cello: " + e.message); }
ok(/Ready to perform|make music/i.test(w.document.getElementById("exclaim").textContent), "악기 장착 감탄사");
try { SB.pickItem("gear_bike"); } catch (e) { errors.push("pickItem bike: " + e.message); }
ok(/Go for a ride|Let's go for a ride/i.test(w.document.getElementById("exclaim").textContent), "자전거 감탄사");
try { SB.pickItem("sport_ski"); } catch (e) { errors.push("pickItem ski: " + e.message); }
ok(/slopes/i.test(w.document.getElementById("exclaim").textContent), "스키 감탄사");

/* 13. 캐릭터 위에 가운·악기가 함께 그려진다 */
try {
  const svg = SB.avatarSvg("girl", 1, 120, { dress: "gown_royal", instrument: "instr_cello" });
  ok(/class="garment" data-cat="dress"/.test(svg), "아바타에 가운 레이어");
  ok(/class="prop" data-cat="instrument"/.test(svg), "아바타 옆에 악기");
  const svg2 = SB.avatarSvg("boy", 1, 120, { outfit: "outfit_tuxedo", gear: "gear_racket" });
  ok(/data-cat="outfit"/.test(svg2), "아바타에 수트 레이어");
  ok(/class="prop" data-cat="gear"/.test(svg2), "아바타 옆에 스포츠 장비");
} catch (e) { errors.push("avatarSvg: " + e.message); }

/* 14. 3장 문장 조립: 예문 듣기 옆 🐢 천천히 버튼 */
try {
  SB.state.level = "m1"; SB.state.pos = 0; SB.state.mission = null; SB.state.sound = true;
  SB.go("words");
} catch (e) { errors.push("go(words)3: " + e.message); }
const slowCalls = [];
const origPlayKey = w.playKey;
w.playKey = function (key, rate) { slowCalls.push([key, rate]); };
let it3 = null;
try {
  const M = SB.state.mission;
  it3 = SB.activeTarget();
  M.wordReads = 3; M.sentReads = 3; M.wordDone = true; M.pg = 3;
  SB.renderWords();
} catch (e) { errors.push("3장 렌더: " + e.message); }
ok(/3장 · 문장 조립/.test(view().innerHTML), "3장 문장 조립 화면이 열린다");
const slowBtns = Array.from(view().querySelectorAll(".listen button.sbtn"));
const slowBtn = slowBtns.find(function (b) { return b.textContent.indexOf("천천히") >= 0; });
ok(!!slowBtn, "3장에 천천히 버튼이 있다");
ok(!!slowBtn && slowBtn.textContent.indexOf("🐢") >= 0, "천천히 버튼에 🐢 표시", slowBtn ? slowBtn.textContent : "");
const slowWrap = slowBtn ? slowBtn.closest(".listen") : null;
ok(!!slowWrap && slowWrap.textContent.indexOf("다시 듣기") >= 0, "예문 듣기(다시 듣기) 버튼 옆에 있다", slowWrap ? slowWrap.textContent.replace(/\s+/g, " ") : "");
try { if (slowBtn) w.eval(slowBtn.getAttribute("onclick")); } catch (e) { errors.push("천천히 클릭: " + e.message); }
ok(slowCalls.length === 1 && slowCalls[0][0] === "s_" + (it3 && it3.id), "누르면 지금 예문 오디오 키를 재생", JSON.stringify(slowCalls[0] || null));
ok(slowCalls.length === 1 && slowCalls[0][1] === 0.75, "느린 속도(0.75배)로 재생 호출", String(slowCalls.length ? slowCalls[0][1] : ""));
ok(!!(it3 && it3.sentence && String(it3.sentence).length > 3), "천천히 들을 예문이 있다", it3 ? String(it3.sentence).slice(0, 40) : "");
/* 다시 듣기와 같은 예문 오디오를, 천천히 버튼만 느리게 */
slowCalls.length = 0;
const normalBtn = slowBtns.find(function (b) { return b.textContent.indexOf("다시 듣기") >= 0; });
try { if (normalBtn) w.eval(normalBtn.getAttribute("onclick")); } catch (e) { errors.push("다시 듣기 클릭: " + e.message); }
ok(!!normalBtn && slowCalls.length === 1 && slowCalls[0][0] === "s_" + (it3 && it3.id) && slowCalls[0][1] === 1, "다시 듣기는 같은 예문을 보통 속도로", JSON.stringify(slowCalls));
/* 1장 천천히 버튼도 같은 느린 재생 함수 */
slowCalls.length = 0;
try { SB.state.mission.pg = 1; SB.renderWords(); } catch (e) { errors.push("1장 복귀: " + e.message); }
const slow1 = Array.from(view().querySelectorAll(".listen button.sbtn")).find(function (b) { return b.textContent.indexOf("천천히") >= 0; });
try { if (slow1) w.eval(slow1.getAttribute("onclick")); } catch (e) { errors.push("1장 천천히: " + e.message); }
ok(!!slow1 && slowCalls.length === 1 && slowCalls[0][1] === 0.75, "1장 천천히와 같은 속도·같은 함수", JSON.stringify(slowCalls));
w.playKey = origPlayKey;

/* 15. 공주풍 드레스 4종 */
const gownIds = ["gown_cinderella", "gown_lavender", "gown_rosegold", "gown_snowqueen"];
gownIds.forEach(function (id) {
  const it = SB.ITEMS[id];
  ok(!!it, "공주 드레스 있음: " + id);
  if (!it) return;
  ok(/Gown$/.test(it.en) && it.n.indexOf("가운") >= 0, "영한 병기 가운 이름: " + id, it.en + " · " + it.n);
  ok(!/long dress/i.test(it.en), "콩글리시 long dress 없음: " + id);
  ok(it.p >= 8000 && it.p <= 20000, "가격 8,000~20,000: " + id, String(it.p));
  ok(it.cat === "dress" && it.tone, "원피스 카테고리 + 색: " + id, it.cat);
  ok(/<g data-gown=/.test(it.art2 || ""), "전용 SVG 그림: " + id);
  ok(!/NaN|undefined/.test(it.art2 || ""), "SVG 좌표 이상 없음: " + id);
  ok((it.art2.match(/<path/g) || []).length >= 8, "그림 요소 충분: " + id, String((it.art2.match(/<path/g) || []).length));
});
ok(new Set(gownIds.map(function (id) { return SB.ITEMS[id].art2; })).size === 4, "네 벌 그림이 모두 다름");
gownIds.forEach(function (id) {
  const svg = SB.avatarSvg("girl", 1, 200, { dress: id });
  ok(/class="garment" data-cat="dress"/.test(svg), "착용 시 드레스 레이어로 그려짐: " + id);
});

/* 16. 공주풍 감탄사 */
try {
  SB.ls.set("coin", "99999");
  SB.ls.setJSON("look", {});
  SB.ls.setJSON("owned", {});
  SB.pickItem("gown_cinderella");
} catch (e) { errors.push("pickItem cinderella: " + e.message); }
const exC = w.document.getElementById("exclaim");
ok(exC && /princess/i.test(exC.textContent), "신데렐라 가운: 공주 감탄사", exC ? exC.textContent.replace(/\s+/g, " ") : "");
try { SB.pickItem("gown_lavender"); } catch (e) { errors.push("pickItem lavender: " + e.message); }
ok(/fairytale/i.test(w.document.getElementById("exclaim").textContent), "라벤더 가운: 동화 감탄사", w.document.getElementById("exclaim").textContent.replace(/\s+/g, " "));
try { SB.pickItem("gown_snowqueen"); } catch (e) { errors.push("pickItem snowqueen: " + e.message); }
ok(/Snow Queen/i.test(w.document.getElementById("exclaim").textContent), "스노우 퀸 감탄사", w.document.getElementById("exclaim").textContent.replace(/\s+/g, " "));

/* 17. 트럼펫 */
const tr = SB.ITEMS.instr_trumpet;
ok(!!tr && tr.en === "Trumpet" && tr.n === "트럼펫", "트럼펫 영한 이름", tr ? tr.en + " · " + tr.n : "");
ok(tr && tr.p >= 1500 && tr.p <= 2500, "트럼펫 가격 1,500~2,500", tr ? String(tr.p) : "");
ok(tr && tr.cat === "instrument", "악기 카테고리", tr ? tr.cat : "");
ok(tr && /data-instr="trumpet"/.test(tr.art2 || ""), "트럼펫 전용 SVG");
ok(tr && (tr.art2.match(/<path/g) || []).length >= 8, "트럼펫 디테일 요소(벨·밸브)", tr ? String((tr.art2.match(/<path/g) || []).length) : "");
try { SB.pickItem("instr_trumpet"); } catch (e) { errors.push("pickItem trumpet: " + e.message); }
ok(/trumpet|fanfare/i.test(w.document.getElementById("exclaim").textContent), "트럼펫 감탄사", w.document.getElementById("exclaim").textContent.replace(/\s+/g, " "));

/* 18. 단어를 바꿨을 때 미션(글자 타일)이 새 단어로 다시 만들어진다 (adult→appreciate 버그 회귀) */
try {
  const st = SB.state;
  st.level = "m1"; st.convItem = null;
  SB.go("words");
  const pool = SB.wordPool(st.level);
  const norm = (x) => String(x).replace(/[^a-zA-Z']/g, "").toLowerCase().split("").sort().join("");
  const tilesOf = (M) => (M.wTiles || []).map(t => String(t).toLowerCase()).sort().join("");

  st.pos = 0; st.mission = null; SB.renderWords();
  const itA = pool[0];
  ok(!!st.mission && st.mission.id === itA.id, "미션에 현재 단어 id가 저장됨", itA.word + " / " + (st.mission ? String(st.mission.id) : "미션 없음"));
  ok(tilesOf(st.mission) === norm(itA.word), "미션 타일이 현재 단어 글자와 일치", itA.word + " / " + (st.mission ? st.mission.wTiles.join("") : ""));

  /* 미션을 일부러 지우지 않고 다음 단어로 넘긴다 (예전 버그 상황) */
  st.pos = 1; SB.renderWords();
  const itB = pool[1];
  ok(st.mission && st.mission.id === itB.id, "단어를 바꾸면 미션이 새 단어로 교체됨", itB.word + " / " + (st.mission ? String(st.mission.id) : "미션 없음"));
  ok(tilesOf(st.mission) === norm(itB.word), "바꾼 단어의 글자 타일로 다시 만들어짐", itB.word + " / " + (st.mission ? st.mission.wTiles.join("") : ""));

  /* 2장(단어 조립) 화면의 뜻과 타일이 같은 단어를 가리키는지 */
  st.mission.pg = 2; SB.renderWords();
  const kq = view().querySelector(".quiz-ko");
  ok(!!kq && kq.textContent.trim() === String(itB.meaning).trim(), "단어 조립 화면의 뜻이 현재 단어와 일치", itB.word + " / " + (kq ? kq.textContent.trim() : "없음"));
  const tileBox = view().querySelector(".tiles");
  const shown = tileBox ? tileBox.textContent.replace(/[^a-zA-Z']/g, "").toLowerCase().split("").sort().join("") : "";
  ok(shown === norm(itB.word), "단어 조립 화면의 글자 타일이 현재 단어와 일치", itB.word + " / " + shown);
  ok(view().innerHTML.indexOf("w_" + itB.id) >= 0, "다시 듣기가 현재 단어 오디오를 가리킴", "w_" + itB.id);
} catch (e) { errors.push("mission-id: " + e.message); }

/* 19. 조립: 중간 끼워넣기 · 개별 빼기 · 순서 옮기기 (2장 단어 조립 / 3장 문장 조립 / 회화 2장) */
try {
  const st = SB.state;
  st.sound = false;
  st.view = "words"; st.convItem = null; st.level = "m1";
  SB.go("words");

  /* 오늘 저장된 조립 진도에 기대지 않도록, 쓰는 단어의 미션 기록을 지운다 */
  function freshMission(pos) {
    st.convItem = null; st.view = "words";
    st.pos = pos; st.mission = null;
    SB.renderWords();
    const pool = SB.wordPool("m1");
    if (st.mission) SB.clearMission(st.mission.id);
    st.mission = null;
    SB.renderWords();
    return { M: st.mission, it: SB.activeTarget(), pool: pool };
  }
  function correctOrder(tiles) {
    const it = SB.activeTarget();
    const pieces = it.sentence.replace(/[.!?]$/, "").split(" ");
    const used = {}, order = [];
    pieces.forEach(function (p) {
      for (let i = 0; i < tiles.length; i++) {
        if (used[i]) continue;
        if (String(tiles[i]).toLowerCase() === p.toLowerCase()) { used[i] = 1; order.push(i); return; }
      }
    });
    return { pieces: pieces, order: order };
  }

  /* 3장 문장 조립: 다 놓기 직전에 빼먹은 조각을 중간에 끼워넣기 */
  let r = freshMission(0);
  const it = r.it, M = st.mission;
  ok(!!M && M.id === it.id, "조립 테스트용 미션 생성", it ? it.word : "");
  M.pg = 3; SB.renderWords();
  const h = view().innerHTML;
  ok(/class="answer[^"]*"[^>]*data-kind="s"/.test(h), "문장 답안 칸에 data-kind=s");
  ok(/class="caret"/.test(h), "문장 답안 칸에 삽입 커서 표시");
  ok(/class="gap"[^>]*data-gap="0"/.test(h), "답안 타일 사이 빈틈(탭하면 커서 이동)");
  ok(/data-tile="0"/.test(h), "후보 조각에 드래그용 data-tile");

  const co = correctOrder(M.sTiles);
  ok(co.order.length === co.pieces.length, "정답 조각 순서를 찾음", co.pieces.join(" "));
  const skip = 1;
  st._suppressTap = false;
  co.order.forEach(function (ti, k) { if (k !== skip) SB.tapTile("s", ti); });
  ok(M.sAnswer.length === co.order.length - 1, "한 조각 빼고 놓임", String(M.sAnswer.length) + "/" + String(co.order.length));
  SB.setCursor("s", skip);
  ok(SB.ansCur(M, "s") === skip, "커서가 빼먹은 자리로 이동", String(SB.ansCur(M, "s")));
  SB.tapTile("s", co.order[skip]);
  ok(M.sAnswer.map(function (i) { return String(M.sTiles[i]).toLowerCase(); }).join(" ") === co.pieces.join(" ").toLowerCase(), "빼먹은 조각이 중간에 끼어들어 정답 순서가 됨", M.sAnswer.map(function (i) { return M.sTiles[i]; }).join(" "));
  ok(!!M.sentDone, "중간 삽입 직후 완성 판정이 정확히 동작", String(M.sentDone));

  /* 개별 빼기: 가운데 타일만 빼고 뒤 타일들은 그대로 */
  r = freshMission(1);
  const M2 = st.mission;
  M2.pg = 3; SB.renderWords();
  const co2 = correctOrder(M2.sTiles);
  st._suppressTap = false;
  co2.order.slice(0, 4).forEach(function (ti) { SB.tapTile("s", ti); });
  const before = M2.sAnswer.slice();
  SB.popTile("s", 1);
  ok(M2.sAnswer.length === 3, "가운데 타일 하나만 빠짐", M2.sAnswer.map(function (i) { return M2.sTiles[i]; }).join(" "));
  ok(M2.sAnswer[0] === before[0] && M2.sAnswer[1] === before[2] && M2.sAnswer[2] === before[3], "뺀 타일 뒤의 타일들은 그대로 남음");
  ok(SB.ansCur(M2, "s") === 1, "뺀 자리로 커서가 감", String(SB.ansCur(M2, "s")));
  ok(M2.sAnswer.indexOf(before[1]) < 0, "뺀 타일은 답안에서 사라짐");
  const usedFlag = view().querySelector('.tiles [data-tile="' + before[1] + '"]');
  ok(!!usedFlag && !/used/.test(usedFlag.className), "뺀 타일이 후보로 다시 돌아옴", usedFlag ? usedFlag.className : "없음");

  /* 순서 옮기기(드래그가 부르는 함수) */
  SB.moveInAnswer("s", 1, 0);
  ok(M2.sAnswer[0] === before[2] && M2.sAnswer.length === 3, "답안 안에서 타일 순서를 옮길 수 있음", M2.sAnswer.map(function (i) { return M2.sTiles[i]; }).join(" "));

  /* 후보 타일을 원하는 자리에 끼워넣기 + 중복 방지 + 답안 밖으로 빼기 */
  r = freshMission(2);
  const M3 = st.mission;
  M3.pg = 3; SB.renderWords();
  const co3 = correctOrder(M3.sTiles);
  st._suppressTap = false;
  SB.tapTile("s", co3.order[0]);
  SB.tapTile("s", co3.order[2]);
  SB.insertFromBank("s", co3.order[1], 1);
  ok(M3.sAnswer.length === 3 && M3.sAnswer[1] === co3.order[1], "드래그 삽입: 후보 타일이 지정한 자리에 들어감", M3.sAnswer.map(function (i) { return M3.sTiles[i]; }).join(" "));
  SB.insertFromBank("s", co3.order[0], 0);
  ok(M3.sAnswer.filter(function (i) { return i === co3.order[0]; }).length === 1, "이미 놓은 타일은 다시 끼워지지 않음");
  const cnt = M3.sAnswer.length;
  SB.moveInAnswer("s", 0, -1);
  ok(M3.sAnswer.length === cnt - 1, "답안 밖으로 끌어내면 그 타일만 빠짐");

  /* 2장 단어 조립도 같은 방식 */
  r = freshMission(0);
  const M4 = st.mission;
  M4.pg = 2; SB.renderWords();
  const wIt = SB.activeTarget();
  const wd = wIt.word.replace(/[^a-zA-Z']/g, "");
  const wOrder = [], usedW = {};
  wd.split("").forEach(function (ch) {
    for (let i = 0; i < M4.wTiles.length; i++) {
      if (usedW[i]) continue;
      if (String(M4.wTiles[i]).toLowerCase() === ch.toLowerCase()) { usedW[i] = 1; wOrder.push(i); return; }
    }
  });
  st._suppressTap = false;
  wOrder.forEach(function (ti, k) { if (k !== 2) SB.tapTile("w", ti); });
  SB.setCursor("w", 2);
  SB.tapTile("w", wOrder[2]);
  ok(M4.wAnswer.map(function (i) { return M4.wTiles[i]; }).join("").toLowerCase() === wd.toLowerCase(), "단어 조립도 중간 글자를 끼워넣어 완성", M4.wAnswer.map(function (i) { return M4.wTiles[i]; }).join(""));
  ok(!!M4.wordDone, "단어 조립 완성 판정", String(M4.wordDone));

  /* 회화 2장(표현 조립)도 같은 조립 로직 */
  st.level = "m1";
  SB.ls.set("conv_lv", "a1");
  st.view = "conv"; st.convItem = null; st.mission = null;
  SB.go("conv");
  if (st.mission) {
    const CM = st.mission; CM.pg = 2; SB.renderConv();
    const hc = view().innerHTML;
    ok(/class="answer[^"]*"[^>]*data-kind="w"/.test(hc), "회화 2장 답안 칸에 data-kind=w");
    ok(/class="caret"/.test(hc), "회화 2장에도 삽입 커서");
    const cw = st.convItem;
    const cpcs = cw.word.split(" ");
    const cUsed = {}, cOrd = [];
    cpcs.forEach(function (p) { for (let i = 0; i < CM.wTiles.length; i++) { if (cUsed[i]) continue; if (String(CM.wTiles[i]).toLowerCase() === p.toLowerCase()) { cUsed[i] = 1; cOrd.push(i); return; } } });
    st._suppressTap = false;
    cOrd.forEach(function (ti, k) { if (k !== 1) SB.tapTile("w", ti); });
    SB.setCursor("w", 1);
    SB.tapTile("w", cOrd[1]);
    ok(CM.wAnswer.map(function (i) { return CM.wTiles[i]; }).join(" ").toLowerCase() === cpcs.join(" ").toLowerCase(), "회화 2장도 중간 끼워넣기로 완성", cw.word);
    ok(!!CM.wordDone, "회화 2장 완성 판정", String(CM.wordDone));
  } else {
    ok(false, "회화 2장 미션 생성", "mission 없음");
  }
  st.view = "words"; st.convItem = null; st.level = "m1";
} catch (e) { errors.push("mid-insert: " + e.message); }

/* 7. 콘솔 오류 없음 */
ok(errors.length === 0, "실행 중 스크립트 오류 없음", errors.slice(0, 3).join(" | "));

console.log(`\nUI 통과 ${pass} · 실패 ${fail}`);
if (fail) { failures.forEach(f => console.log("  - " + f)); process.exit(1); }
