# -*- coding: utf-8 -*-
"""슈퍼보카 학습 로그 E2E (2): 나머지 학습 화면의 채점 훅이 모두 기록되는지 확인.
시험(test)·문법(grammar)·리딩(reading)·복습(review)·종합점검(checkpoint)·회화(conv)·상황회화(scene)
   python3 tools/e2e_views.py
"""
import functools, http.server, json, threading, time, urllib.request, urllib.parse, sys

ROOT = "/workspace/work/boca-repo"
PORT = 8941
BASE = "https://textdb.online"
ROSTER_KEY = "svl-roster-7q2k"
UID = "u_testbot02"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36"

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv

def http_get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read().decode("utf-8")

def http_post_update(key, value):
    data = urllib.parse.urlencode({"key": key, "value": value}).encode("utf-8")
    req = urllib.request.Request(BASE + "/update", data=data, headers={"User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded", "Origin": "https://jyh4vpbk5n-svg.github.io"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))

def main():
    from playwright.sync_api import sync_playwright
    srv = serve()
    results = {"ok": True, "checks": []}
    def check(cond, name, extra=""):
        results["checks"].append({"name": name, "ok": bool(cond), "extra": str(extra)[:400]})
        if not cond: results["ok"] = False
        print(("PASS " if cond else "FAIL ") + name + (("  [" + str(extra)[:240] + "]") if extra else ""))

    with sync_playwright() as p:
        br = p.chromium.launch()
        ctx = br.new_context(viewport={"width": 390, "height": 844}, locale="ko-KR")
        def route(r):
            u = r.request.url
            if u.startswith("http://127.0.0.1") or "textdb.online" in u: r.continue_()
            else: r.abort()
        ctx.route("**/*", route)
        page = ctx.new_page()
        pageerrors = []
        page.on("pageerror", lambda e: pageerrors.append(str(e)))
        page.add_init_script("""
          try {
            if (!localStorage.getItem('sb2_track')) {
              localStorage.setItem('sb2_track', 'study');
              localStorage.setItem('sb2_app_level', 'm1');
              localStorage.setItem('sb2_sb_name', '뷰테스트');
              localStorage.setItem('sb2_sb_gender', 'boy');
              localStorage.setItem('sv_uid', 'u_testbot02');
              localStorage.setItem('sb_uname', '뷰테스트');
              localStorage.setItem('sb2_app_sound', 'off');
              localStorage.setItem('sb2_sfxvol', '0');
            }
          } catch (e) {}
        """)
        page.goto("http://127.0.0.1:%d/index.html" % PORT)
        page.wait_for_timeout(1500)

        def wait_drain():
            try:
                page.wait_for_function("StudyLogger.outbox().length === 0", timeout=12000)
                return True
            except Exception:
                return False
        def last_sends(n=3):
            return page.evaluate("StudyLogger.status().sends.slice(-%d)" % n)

        # ---------- 단어 1개 학습(기록용) ----------
        page.click("button[onclick=\"go('words')\"]")
        page.wait_for_timeout(600)
        w = page.evaluate("activeTarget().word")
        page.evaluate("(w)=>{ for(let i=0;i<3;i++) listenDone(true, w, 'word'); }", w)
        page.wait_for_timeout(200)
        page.evaluate("()=>{ for(let i=0;i<3;i++) listenDone(true, 'ok', 'sentence'); }")
        page.wait_for_timeout(200)
        page.evaluate("()=>{ const M=state.mission, it=activeTarget(); M.wordDone=true; M.sentDone=true; markWord(it.id); }")
        page.wait_for_timeout(300)
        page.evaluate("go('home')")
        page.wait_for_timeout(400)
        check(wait_drain(), "단어 학습 flush → drain 완료", last_sends())

        # ---------- 시험 ----------
        page.evaluate("go('test')")
        page.wait_for_timeout(300)
        nt = page.evaluate("state.test.items.length")
        page.evaluate("""() => {
          const T = state.test;
          for (let k = 0; k < T.items.length; k++) {
            const q = T.items[T.i];
            if (q.kind === 'spell' || (q.kind === 'blank' && !q.opts)) {
              T.typed = (k === 0) ? 'zzzz' : q.word;   // 첫 문제는 일부러 오답
            } else {
              const pick = (k === 0) ? ((q.ans + 1) % q.opts.length) : q.ans;
              answerTest(pick);
            }
            if (q.kind === 'spell' || (q.kind === 'blank' && !q.opts)) answerTest();
            nextTest();
          }
        }""")
        page.wait_for_timeout(500)
        st = page.evaluate("StudyLogger.status()")
        pending = page.evaluate("StudyLogger.outbox().length")
        page.wait_for_timeout(1200)
        sends = last_sends(2)
        check(any(s.get("note") == "post" and s.get("track") == "test:m1" for s in sends), "시험 완료 → flush(test:m1)", sends)
        check(wait_drain(), "시험 기록 drain 완료", page.evaluate("StudyLogger.outbox().length"))
        page.evaluate("go('home')")
        page.wait_for_timeout(300)

        # ---------- 문법 ----------
        page.evaluate("go('grammar')")
        page.wait_for_timeout(300)
        page.evaluate("startGrammarQuiz()")
        page.wait_for_timeout(200)
        page.evaluate("""() => {
          const S = state.grammar;
          for (let k = 0; k < S.qs.length; k++) {
            const q = S.qs[S.i];
            answerGrammar((k === 0) ? ((q.ans + 1) % 4) : q.ans);
            nextGrammar();
          }
        }""")
        page.wait_for_timeout(500)
        page.wait_for_timeout(1200)
        sends = last_sends(2)
        check(any(s.get("note") == "post" and s.get("track") == "grammar:m1" for s in sends), "문법 완료 → flush(grammar:m1)", sends)
        check(wait_drain(), "문법 기록 drain 완료")
        page.evaluate("go('home')")
        page.wait_for_timeout(300)

        # ---------- 리딩 ----------
        page.evaluate("go('reading'); openPassage(0); startReadingQuiz();")
        page.wait_for_timeout(300)
        page.evaluate("""() => {
          const S = state.reading;
          for (let k = 0; k < 4; k++) {
            const lvl = state.level, p = RD[lvl][blockIndex(lvl)].passages[state.passageIdx];
            const q = p.qs[S.i];
            answerReading((k === 0) ? ((q.ans + 1) % q.opts.length) : q.ans);
            nextReading();
          }
        }""")
        page.wait_for_timeout(500)
        page.wait_for_timeout(1200)
        sends = last_sends(2)
        check(any(s.get("note") == "post" and s.get("track") == "reading:m1" for s in sends), "리딩 결과 → flush(reading:m1)", sends)
        check(wait_drain(), "리딩 기록 drain 완료")
        page.evaluate("go('home')")
        page.wait_for_timeout(300)

        # ---------- 필수 복습 ----------
        page.evaluate("mustAdd('m1_001'); mustAdd('m1_002'); startReview();")
        page.wait_for_timeout(300)
        page.evaluate("""() => {
          const R = state.rev;
          for (let k = 0; k < R.items.length; k++) {
            answerReview((k === 0) ? ((R.ans + 1) % R.opts.length) : R.ans);
            nextReview();
          }
        }""")
        page.wait_for_timeout(500)
        page.wait_for_timeout(1200)
        sends = last_sends(2)
        check(any(s.get("note") == "post" and s.get("track") == "review" for s in sends), "복습 끝 → flush(review)", sends)
        check(wait_drain(), "복습 기록 drain 완료")
        page.evaluate("go('home')")
        page.wait_for_timeout(300)

        # ---------- 종합 점검 ----------
        page.evaluate("state.cp = null; go('checkpoint');")
        page.wait_for_timeout(300)
        ni = page.evaluate("state.cp && state.cp.items ? state.cp.items.length : 0")
        page.evaluate("""() => {
          const T = state.cp;
          for (let k = 0; k < T.items.length; k++) {
            const q = T.items[T.i];
            answerCheckpoint(k === 0 ? ((q.ans + 1) % q.opts.length) : q.ans);
            nextCheckpoint();
          }
        }""")
        page.wait_for_timeout(500)
        page.wait_for_timeout(1200)
        sends = last_sends(2)
        check(any(s.get("note") == "post" and s.get("track") == "checkpoint" for s in sends), "종합점검 끝 → flush(checkpoint)", (ni, sends))
        check(wait_drain(), "종합점검 기록 drain 완료")
        page.evaluate("go('home')")
        page.wait_for_timeout(300)

        # ---------- 실생활 회화(conv) ----------
        page.evaluate("ls.set('track','conv'); ls.set('conv_lv','a1'); go('home'); go('conv');")
        page.wait_for_timeout(500)
        pc = page.evaluate("state.convItem.word")
        page.evaluate("(w)=>{ for(let i=0;i<3;i++) listenDone(true, w, 'word'); }", pc)
        page.wait_for_timeout(200)
        page.evaluate("state.mission.pg = 2; renderConv();")
        page.wait_for_timeout(200)
        page.evaluate("""() => {
          const it = state.convItem, M = state.mission;
          const parts = it.word.split(' ');
          const used = {}, order = [];
          parts.forEach(p => { for (let i=0;i<M.wTiles.length;i++){ if(!used[i] && String(M.wTiles[i]).toLowerCase()===p.toLowerCase()){ used[i]=1; order.push(i); break; } } });
          // 일부러 한 번 틀리게: 마지막 조각부터
          tapTile('w', order[order.length-1]);
          tapTile('w', order[0]);
          for (let i=1; i<order.length-1; i++) tapTile('w', order[i]);
        }""")
        page.wait_for_timeout(800)
        page.evaluate("""() => {
          const it = state.convItem, M = state.mission;
          if (!M.wordDone) {
            const parts = it.word.split(' ');
            const used = {}, order = [];
            parts.forEach(p => { for (let i=0;i<M.wTiles.length;i++){ if(!used[i] && String(M.wTiles[i]).toLowerCase()===p.toLowerCase()){ used[i]=1; order.push(i); break; } } });
            order.forEach(i => tapTile('w', i));
          }
        }""")
        page.wait_for_timeout(400)
        page.evaluate("markConv(state.convItem.id)")
        page.wait_for_timeout(400)
        page.evaluate("go('home')")
        page.wait_for_timeout(500)
        check(wait_drain(), "회화 flush drain 완료", last_sends(3))
        sends = last_sends(3)
        check(any(s.get("track") == "conv:a1" for s in sends), "회화 기록 track=conv:a1", sends)
        page.evaluate("go('home')")
        page.wait_for_timeout(200)

        # ---------- 상황 회화(scene) ----------
        page.evaluate("() => { const scs = (window.CONV_DATA.scenes||[]); if (scs.length) openScene(scs[0].id); }")
        page.wait_for_timeout(400)
        page.evaluate("""() => {
          const S = state.scene; if (!S) return;
          const sc = sceneById(S.id);
          for (let k = 0; k < sc.qs.length; k++) {
            answerScene(k === 0 ? ((sc.qs[S.i].a + 1) % sc.qs[S.i].opts.length) : sc.qs[S.i].a);
            nextSceneQ();
          }
        }""")
        page.wait_for_timeout(500)
        page.wait_for_timeout(1200)
        sends = last_sends(3)
        check(any(s.get("track", "").startswith("scene:") for s in sends), "상황회화 끝 → flush(scene:*)", sends)
        check(wait_drain(), "상황회화 기록 drain 완료")
        page.evaluate("go('home')")
        page.wait_for_timeout(300)

        check(len(pageerrors) == 0, "페이지 JS 오류 없음", pageerrors[:3])
        br.close()

    # ---------- textdb 에서 기록 확인 ----------
    date = time.strftime("%Y%m%d", time.gmtime(time.time() + 9 * 3600))
    dkey = "svl-u-%s-%s" % (UID, date)
    text = ""
    for _ in range(10):
        text = http_get(BASE + "/" + dkey) or ""
        if text.strip(): break
        time.sleep(1.5)
    recs = []
    for l in text.splitlines():
        if not l.strip(): continue
        try: recs.append(json.loads(l))
        except Exception: pass
    tracks = sorted(set(r.get("track") for r in recs))
    print("doc:", dkey, "records:", len(recs), "tracks:", tracks)
    for r in recs:
        print("  ", r.get("track"), "dur", r.get("duration_sec"), "studied", r.get("studied_count"), "wrong", r.get("wrong_count"), "|", (r.get("payload_json") or "")[:160])
    for t in ["test:m1", "grammar:m1", "reading:m1", "review", "checkpoint", "conv:a1"]:
        check(t in tracks, "textdb 문서에 track %s" % t, tracks)
    check(any(str(t).startswith("scene:") for t in tracks), "textdb 문서에 scene:* track", tracks)
    # 오답 유형 확인
    for r in recs:
        try: pj = json.loads(r.get("payload_json") or "{}")
        except Exception: pj = {}
        if r.get("track") == "test:m1":
            check(any("퀴즈" in k for w in pj.get("wrong", []) for k in w.get("kinds", [])), "시험 오답 유형에 퀴즈", pj.get("weak"))
        if r.get("track") == "reading:m1":
            check(any("리딩" in k for w in pj.get("wrong", []) for k in w.get("kinds", [])), "리딩 오답 유형에 리딩", pj.get("weak"))
        if r.get("track") == "conv:a1":
            check(bool(pj.get("weak", {}).get("조립")) or bool(pj.get("weak", {}).get("발음")), "회화 오답 유형(발음/조립)", pj.get("weak"))
    results["records"] = recs
    print(json.dumps({"ok": results["ok"], "passed": sum(1 for c in results["checks"] if c["ok"]), "total": len(results["checks"])}, ensure_ascii=False))
    with open("/workspace/work/boca-repo/tools/e2e_views_result.json", "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=1)

    # 테스트 기록 정리
    try:
        http_post_update(dkey, "")
        ro = json.loads(http_get(BASE + "/" + ROSTER_KEY) or "{}")
        if UID in ro:
            ro.pop(UID, None); http_post_update(ROSTER_KEY, json.dumps(ro))
        print("cleanup done")
    except Exception as e:
        print("cleanup err", e)
    srv.shutdown()
    sys.exit(0 if results["ok"] else 1)

if __name__ == "__main__":
    main()
