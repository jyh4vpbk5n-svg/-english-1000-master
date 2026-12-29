# -*- coding: utf-8 -*-
"""슈퍼보카 학습 로그 E2E: 실제 브라우저(Playwright Chromium)에서
단어 학습(딴 것 오답·정답·조립 오답·조립 정답·소요시간)을 한 뒤
홈으로 나가기 / pagehide 때 textdb.online 으로 기록이 전송되는지 확인한다.
   python3 tools/e2e_studylog.py
"""
import functools, http.server, json, threading, time, urllib.request, urllib.parse, sys

ROOT = "/workspace/work/boca-repo"
PORT = 8931
BASE = "https://textdb.online"
ROSTER_KEY = "svl-roster-7q2k"
UID = "u_testbot01"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36"

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve():
    h = functools.partial(Quiet, directory=ROOT)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h)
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
            if u.startswith("http://127.0.0.1") or "textdb.online" in u:
                r.continue_()
            else:
                r.abort()
        ctx.route("**/*", route)
        page = ctx.new_page()
        pageerrors = []
        page.on("pageerror", lambda e: pageerrors.append(str(e)))
        page.add_init_script("""
          try {
            if (!localStorage.getItem('sb2_track')) {
              localStorage.setItem('sb2_track', 'study');
              localStorage.setItem('sb2_app_level', 'm1');
              localStorage.setItem('sb2_sb_name', '테스트봇');
              localStorage.setItem('sb2_sb_gender', 'girl');
              localStorage.setItem('sv_uid', 'u_testbot01');
              localStorage.setItem('sb_uname', '테스트봇');
              localStorage.setItem('sb2_app_sound', 'off');
              localStorage.setItem('sb2_sfxvol', '0');
            }
          } catch (e) {}
        """)

        page.goto("http://127.0.0.1:%d/index.html" % PORT)
        page.wait_for_timeout(1800)

        st = page.evaluate("StudyLogger && StudyLogger.status()")
        check(st and st.get("uid") == UID, "StudyLogger 로드·uid(sv_uid) 유지", st)
        check(page.locator("button[onclick=\"go('words')\"]").count() >= 1, "홈 화면 표시")

        # 1. 단어 학습 화면으로 이동
        page.click("button[onclick=\"go('words')\"]")
        page.wait_for_timeout(800)
        st = page.evaluate("StudyLogger.status()")
        check(st["view"] == "words" and st["track"].startswith("word:"), "단어 화면 진입 → track=word:m1", st)

        word = page.evaluate("activeTarget().word")
        print("study word:", word)

        # 2. 따라말하기: 오답 1번 + 정답 3번 (단어), 예문 오답 1번 + 정답 3번
        page.evaluate("listenDone(false, 'blah', 'word')")
        page.wait_for_timeout(200)
        page.evaluate("(w) => { for (let i=0;i<3;i++) listenDone(true, w, 'word'); }", word)
        page.wait_for_timeout(200)
        page.evaluate("listenDone(false, 'blah blah', 'sentence')")
        page.wait_for_timeout(200)
        page.evaluate("() => { for (let i=0;i<3;i++) listenDone(true, 'ok', 'sentence'); }")
        page.wait_for_timeout(300)
        ready = page.evaluate("firstStepReady(state.mission)")
        check(ready is True, "따라말하기 통과(1장→2장 열림)", ready)
        st = page.evaluate("StudyLogger.status()")
        check(st["attempts"] == 8 and st["wrong"] == 2, "발음 채점 기록: 시도 8·오답 2", st)

        # 3. 몇 초간 실제 활동(마우스 움직임)하며 소요시간 누적
        for i in range(7):
            page.mouse.move(120 + i * 10, 500 + (i % 3) * 20)
            page.wait_for_timeout(1000)
        st = page.evaluate("StudyLogger.status()")
        check(st["dur"] >= 6, "활동 중 소요시간 누적(≥6초)", st["dur"])

        # 4. 2장: 단어 조립 — 일부러 틀리게(거꾸로) → 다시 맞게
        page.locator("button.btn.primary", has_text="2장").click()
        page.wait_for_timeout(400)
        need = page.evaluate("state.mission.wTiles.length")
        for i in range(need - 1, -1, -1):
            page.locator('button.tile[data-tile="%d"]' % i).click()
            page.wait_for_timeout(60)
        page.wait_for_timeout(900)
        st = page.evaluate("StudyLogger.status()")
        check(st["wrong"] == 3, "단어 조립 오답 기록(누적 오답 3)", st)
        order = page.evaluate("""(w) => {
            const tiles = state.mission.wTiles;
            const target = w.replace(/[^a-zA-Z']/g, '').split('');
            const used = {}, out = [];
            target.forEach(ch => { for (let i=0;i<tiles.length;i++){ if(!used[i] && String(tiles[i]).toLowerCase()===ch.toLowerCase()){ used[i]=1; out.push(i); break; } } });
            return out;
        }""", word)
        for i in order:
            page.locator('button.tile[data-tile="%d"]' % i).click()
            page.wait_for_timeout(60)
        page.wait_for_timeout(500)
        check(page.evaluate("state.mission.wordDone") is True, "단어 조립 정답 완료")

        # 5. 3장: 문장 조립 — 맞게
        page.locator("button.btn.primary", has_text="3장").click()
        page.wait_for_timeout(400)
        order_s = page.evaluate("""() => {
            const it = activeTarget();
            const parts = it.sentence.replace(/[.!?]$/, '').split(' ');
            const tiles = state.mission.sTiles;
            const used = {}, out = [];
            parts.forEach(p => { for (let i=0;i<tiles.length;i++){ if(!used[i] && String(tiles[i]).toLowerCase()===p.toLowerCase()){ used[i]=1; out.push(i); break; } } });
            return out;
        }""")
        for i in order_s:
            page.locator('button.tile[data-tile="%d"]' % i).click()
            page.wait_for_timeout(60)
        page.wait_for_timeout(400)
        page.locator("button.btn", has_text="외웠어요").click()
        page.wait_for_timeout(600)

        # 6. 조금 더 활동 후 홈으로 나가기 → flush
        for i in range(3):
            page.mouse.move(150 + i * 15, 520)
            page.wait_for_timeout(1000)
        st_before = page.evaluate("StudyLogger.status()")
        print("before leave:", json.dumps(st_before, ensure_ascii=False)[:300])
        page.locator("button.back").click()
        page.wait_for_timeout(2500)
        st_after = page.evaluate("StudyLogger.status()")
        check(st_after["view"] == "home", "홈으로 이동", st_after.get("view"))
        check(len(st_after["sends"]) >= 1, "홈으로 나갈 때 전송 시작", st_after["sends"])
        check(st_after["outbox"] == 0, "전송 확인 완료(outbox 비었음)", st_after["outbox"])
        page.screenshot(path="/workspace/work/boca-repo/tools/e2e_home.png")

        # 7. 다시 단어 화면 → 한 문제 → pagehide 로 전송
        page.click("button[onclick=\"go('words')\"]")
        page.wait_for_timeout(800)
        w2 = page.evaluate("activeTarget().word")
        page.evaluate("(w) => listenDone(true, w, 'word')", w2)
        page.wait_for_timeout(2500)
        page.mouse.move(200, 400)
        page.wait_for_timeout(1200)
        st2 = page.evaluate("StudyLogger.status()")
        print("second session:", json.dumps(st2, ensure_ascii=False)[:300])
        page.goto("about:blank")   # 실제 페이지 이탈 → pagehide
        page.wait_for_timeout(1500)

        check(len(pageerrors) == 0, "페이지 JS 오류 없음", pageerrors[:3])
        br.close()

    # 8. textdb.online 에서 실제 수신 확인 (roster → uid 문서)
    roster = {}
    for _ in range(8):
        try:
            roster = json.loads(http_get(BASE + "/" + ROSTER_KEY) or "{}")
        except Exception as e:
            print("roster read err", e)
        if UID in roster: break
        time.sleep(1.5)
    print("roster keys:", list(roster.keys()))
    check(UID in roster, "roster에 테스트봇 uid 등록", roster.get(UID))
    check(roster.get(UID, {}).get("n") == "테스트봇", "roster 이름=테스트봇", roster.get(UID))

    date = time.strftime("%Y%m%d", time.gmtime(time.time() + 9 * 3600))
    dkey = "svl-u-%s-%s" % (UID, date)
    text = ""
    for _ in range(8):
        text = http_get(BASE + "/" + dkey) or ""
        if text.strip(): break
        time.sleep(1.5)
    lines = [l for l in text.splitlines() if l.strip()]
    recs = []
    for l in lines:
        try: recs.append(json.loads(l))
        except Exception: pass
    print("doc key:", dkey, "lines:", len(lines))
    check(len(recs) >= 2, "textdb 문서에 테스트봇 기록 ≥2건", len(recs))
    for r in recs:
        print("  REC", json.dumps({k: r.get(k) for k in ("rid", "date", "track", "duration_sec", "studied_count", "wrong_count")}, ensure_ascii=False))
    if recs:
        r0 = recs[0]
        for k in ("uid", "name", "date", "track", "duration_sec", "studied_count", "wrong_count", "payload_json"):
            check(k in r0, "레코드 필드 " + k, str(r0.get(k))[:80])
        check(r0.get("uid") == UID, "uid=u_testbot01", r0.get("uid"))
        check(r0.get("name") == "테스트봇", "name=테스트봇", r0.get("name"))
        check(r0.get("track") == "word:m1", "track=word:m1", r0.get("track"))
        check(r0.get("duration_sec", 0) >= 10, "duration_sec 실제 누적(≥10초)", r0.get("duration_sec"))
        check(r0.get("wrong_count") == 3, "wrong_count=3 (발음 2 + 조립 1)", r0.get("wrong_count"))
        check(r0.get("studied_count") >= 1, "studied_count≥1", r0.get("studied_count"))
        try: pj = json.loads(r0.get("payload_json") or "{}")
        except Exception: pj = {}
        print("payload_json:", json.dumps(pj, ensure_ascii=False)[:800])
        check(pj.get("attempts", 0) >= 11, "payload attempts≥11", pj.get("attempts"))
        check(bool(pj.get("weak", {}).get("발음")) and bool(pj.get("weak", {}).get("조립")), "weak 유형(발음·조립)", pj.get("weak"))
        check(len(pj.get("wrong", [])) >= 1 and any("발음" in k for w in pj.get("wrong", []) for k in w.get("kinds", [])), "wrong 항목에 실패 유형", json.dumps(pj.get("wrong", []), ensure_ascii=False)[:200])
        check(word in (pj.get("studied") or []), "studied 목록에 공부한 단어", pj.get("studied"))
    results["records"] = recs
    results["roster_entry"] = roster.get(UID)
    print(json.dumps({"ok": results["ok"], "passed": sum(1 for c in results["checks"] if c["ok"]), "total": len(results["checks"])}, ensure_ascii=False))
    with open("/workspace/work/boca-repo/tools/e2e_studylog_result.json", "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=1)

    # 9. 테스트봇 기록 정리(실제 집계에 섞이지 않게): 문서·roster 에서 제거
    try:
        http_post_update(dkey, "")
        ro = json.loads(http_get(BASE + "/" + ROSTER_KEY) or "{}")
        if UID in ro:
            ro.pop(UID, None)
            http_post_update(ROSTER_KEY, json.dumps(ro))
        print("cleanup done (testbot doc/roster removed)")
    except Exception as e:
        print("cleanup err", e)

    srv.shutdown()
    sys.exit(0 if results["ok"] else 1)

if __name__ == "__main__":
    main()
