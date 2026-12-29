# -*- coding: utf-8 -*-
"""슈퍼보카 학습 로그 — 유휴(60초)·백그라운드(visibilitychange) 시간 누적 중지 검증.
   python3 tools/e2e_idle.py   (약 90초 소요)
"""
import functools, http.server, json, threading, time, sys, urllib.request, urllib.parse

ROOT = "/workspace/work/boca-repo"
PORT = 8951
UID = "u_testbot05"
BASE = "https://textdb.online"
ROSTER_KEY = "svl-roster-7q2k"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36"

def http_get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read().decode("utf-8")

def http_post_update(key, value):
    data = urllib.parse.urlencode({"key": key, "value": value}).encode("utf-8")
    req = urllib.request.Request(BASE + "/update", data=data, headers={"User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded", "Origin": "https://jyh4vpbk5n-svg.github.io"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))

def cleanup():
    try:
        d = time.strftime("%Y%m%d", time.gmtime(time.time() + 9 * 3600))
        http_post_update("svl-u-%s-%s" % (UID, d), "")
        ro = json.loads(http_get(BASE + "/" + ROSTER_KEY) or "{}")
        if UID in ro:
            ro.pop(UID); http_post_update(ROSTER_KEY, json.dumps(ro))
    except Exception as e:
        print("cleanup err", e)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv

def main():
    from playwright.sync_api import sync_playwright
    srv = serve()
    ok = True
    def check(c, name, extra=""):
        nonlocal ok
        print(("PASS " if c else "FAIL ") + name + (("  [" + str(extra) + "]") if extra != "" else ""))
        if not c: ok = False

    with sync_playwright() as p:
        br = p.chromium.launch()
        ctx = br.new_context(viewport={"width": 390, "height": 844}, locale="ko-KR")
        def route(r):
            u = r.request.url
            if u.startswith("http://127.0.0.1") or "textdb.online" in u: r.continue_()
            else: r.abort()
        ctx.route("**/*", route)
        page = ctx.new_page()
        page.add_init_script("""
          try {
            if (!localStorage.getItem('sb2_track')) {
              localStorage.setItem('sb2_track', 'study');
              localStorage.setItem('sb2_app_level', 'm1');
              localStorage.setItem('sb2_sb_name', '테스트봇');
              localStorage.setItem('sv_uid', 'u_testbot05');
              localStorage.setItem('sb_uname', '테스트봇');
              localStorage.setItem('sb2_app_sound', 'off');
              localStorage.setItem('sb2_sfxvol', '0');
            }
          } catch (e) {}
        """)
        page.goto("http://127.0.0.1:%d/index.html" % PORT)
        page.wait_for_timeout(1200)
        page.evaluate("go('words')")
        page.wait_for_timeout(1000)
        d0 = page.evaluate("StudyLogger.status().dur")
        print("t0 dur", d0)

        # 1) 아무 입력 없이 66초 대기 → 60초까지만 누적되고 유휴 정지
        page.wait_for_timeout(66000)
        d1 = page.evaluate("StudyLogger.status().dur")
        check(55 <= d1 <= 64, "입력 없이 66초: 60초까지만 누적(유휴 정지)", d1)
        page.wait_for_timeout(5000)
        d2 = page.evaluate("StudyLogger.status().dur")
        check(d2 - d1 <= 1, "계속 입력 없음: 유휴 중 시간 누적 멈춤", (d1, d2))

        # 2) 입력(pointerdown) → 다시 누적
        page.evaluate("document.body.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true}))")
        page.wait_for_timeout(4200)
        d3 = page.evaluate("StudyLogger.status().dur")
        check(d3 - d2 >= 3, "입력이 생기면 시간 누적 재개", (d2, d3))

        # 3) 백그라운드(visibilitychange hidden) → 전송 후 시간 누적 중지
        page.evaluate("""() => {
          Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
          document.dispatchEvent(new Event('visibilitychange'));
        }""")
        page.wait_for_timeout(600)
        st = page.evaluate("StudyLogger.status()")
        check(any(s.get("track") == "word:m1" for s in st["sends"]), "hidden 이벤트 → 전송(flush)", st["sends"][-1:] if st["sends"] else [])
        page.wait_for_timeout(4200)
        d4 = page.evaluate("StudyLogger.status().dur")
        check(d4 <= 1, "백그라운드 동안 시간 누적 멈춤(새 조각 0)", d4)

        # 4) 다시 보이면(visible) 누적 재개
        page.evaluate("""() => {
          Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
          document.dispatchEvent(new Event('visibilitychange'));
        }""")
        page.wait_for_timeout(3200)
        d5 = page.evaluate("StudyLogger.status().dur")
        check(d5 >= 2, "다시 보이면 시간 누적 재개", d5)

        # 5) 홈으로 나가면 flush
        page.evaluate("go('home')")
        page.wait_for_timeout(1500)
        st = page.evaluate("StudyLogger.status()")
        check(st["view"] == "home" and st["outbox"] == 0, "홈 이탈 flush·drain 완료", (st["view"], st["outbox"]))
        br.close()
    srv.shutdown()
    cleanup()
    print("RESULT", "OK" if ok else "FAIL")
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    main()
