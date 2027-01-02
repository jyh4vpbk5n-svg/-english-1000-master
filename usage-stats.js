/* ============================================================
   사용 현황 집계 (익명 카운터) — 슈퍼보카 · Daily Bread 공용
   ------------------------------------------------------------
   · 날짜별(한국시간 KST) 사용자 수(uv) · 접속 수(pv), 누적 사용자 수만 센다.
   · 이름·학생 정보·기기 식별자 등 개인정보는 아무것도 보내지 않는다.
     같은 날 같은 기기인지는 이 기기의 localStorage 플래그로만 판단한다.
   · 앱 기능을 막지 않도록 모든 요청은 비동기로 보내고, 실패해도 조용히 넘어간다.
   · 카운터: https://abacus.jasoncameron.dev (무료·CORS 지원)
   ============================================================ */
(function () {
  'use strict';
  if (window.UsageStats) return;

  var NS = 'jyh4vpbk5n-svg.github.io';
  var API = 'https://abacus.jasoncameron.dev';
  var TIMEOUT = 12000;
  var PW_HASH = 1509383;          /* 관리자 비밀번호 4자리(해시 비교) */
  var LOCK_TRIES = 5, LOCK_MS = 30000;

  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* ---------- 한국시간 날짜 ---------- */
  function kstDate(offsetDays) {
    var t = Date.now() + (offsetDays || 0) * 86400000 + 9 * 3600000;
    return new Date(t).toISOString().slice(0, 10);
  }
  function kstStamp() {
    var d = new Date(Date.now() + 9 * 3600000);
    return d.toISOString().slice(11, 16);
  }
  function weekdayKo(dateStr) {
    var p = dateStr.split('-');
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    return ['일', '월', '화', '수', '목', '금', '토'][d.getUTCDay()];
  }

  /* ---------- 요청 ---------- */
  function request(path, tries) {
    tries = tries == null ? 2 : tries;
    var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) {} }, TIMEOUT) : null;
    var opt = { method: 'GET', mode: 'cors', cache: 'no-store', credentials: 'omit' };
    if (ctl) opt.signal = ctl.signal;
    return fetch(API + path, opt).then(function (r) {
      if (timer) { clearTimeout(timer); timer = null; }
      if (r.status === 404) return { value: 0, missing: true };
      if (r.status === 429 || r.status >= 500) {
        if (tries > 0) {
          var wait = 1800 + (2 - tries) * 1200;
          var ra = +r.headers.get('Retry-After');
          if (ra > 0 && ra < 15) wait = ra * 1000;
          return delay(wait).then(function () { return request(path, tries - 1); });
        }
        throw new Error('HTTP ' + r.status);
      }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json().then(function (j) {
        var v = +((j && j.value) || 0);
        return { value: isFinite(v) && v > 0 ? v : 0 };
      });
    }, function (err) {
      if (timer) { clearTimeout(timer); timer = null; }
      if (tries > 0) return delay(1600).then(function () { return request(path, tries - 1); });
      throw err;
    });
  }
  function delay(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }
  function hit(key) { return request('/hit/' + NS + '/' + key, 2); }
  function get(key) { return request('/get/' + NS + '/' + key, 2); }

  /* 여러 요청을 조금씩 나눠 보낸다(한 번에 몰아치지 않게) */
  function pool(jobs, limit) {
    var i = 0, running = 0, done = 0;
    return new Promise(function (resolve) {
      if (!jobs.length) return resolve();
      function next() {
        while (running < limit && i < jobs.length) {
          (function (job) {
            running++;
            job().then(function () { running--; done++; step(); }, function () { running--; done++; step(); });
          })(jobs[i++]);
        }
      }
      function step() { if (done >= jobs.length) resolve(); else next(); }
      next();
    });
  }

  /* ---------- 기록(집계) ---------- */
  /* app: 'sb'(슈퍼보카) | 'db'(Daily Bread) */
  function track(app) {
    if (!app || !window.fetch) return Promise.resolve();
    var day = kstDate(0);
    var jobs = [];

    /* 접속 수: 열 때마다 +1 */
    jobs.push(function () { return hit(app + '-pv-' + day); });
    jobs.push(function () { return hit(app + '-pv-all'); });

    /* 오늘 사용자 수: 이 기기에서 오늘 처음 열었을 때만 +1 */
    var dk = 'usage_uv_' + app + '_' + day;
    if (lsGet(dk) !== '1') {
      jobs.push(function () {
        return hit(app + '-uv-' + day).then(function () { lsSet(dk, '1'); });
      });
    }

    /* 누적 사용자 수: 이 기기에서 처음 열었을 때 한 번만 +1 */
    var tk = 'usage_uvall_' + app;
    if (lsGet(tk) !== '1') {
      jobs.push(function () {
        return hit(app + '-uv-all').then(function () { lsSet(tk, '1'); });
      });
    }

    return pool(jobs, 2)['catch'](function () {});
  }

  /* ---------- 읽기(현황) ---------- */
  function load(app, days) {
    days = days || 7;
    var out = {
      app: app, at: kstStamp(),
      rows: [],            /* 최근 7일: {date, wd, uv, pv} */
      today: null, yday: null,
      total: { uv: 0, pv: 0 },
      misses: 0, errors: 0
    };
    var jobs = [];
    var hasGet = !!window.fetch;

    function put(row, field, key) {
      jobs.push(function () {
        return get(key).then(function (r) { row[field] = r.value; },
          function () { row[field] = null; out.errors++; });
      });
    }

    for (var i = days - 1; i >= 0; i--) {
      var date = kstDate(-i);
      var row = { date: date, wd: weekdayKo(date), uv: 0, pv: 0 };
      out.rows.push(row);
      if (!hasGet) { row.uv = null; row.pv = null; continue; }
      put(row, 'uv', app + '-uv-' + date);
      put(row, 'pv', app + '-pv-' + date);
    }
    if (!hasGet) { out.total.uv = null; out.total.pv = null; }
    else {
      jobs.push(function () {
        return get(app + '-uv-all').then(function (r) { out.total.uv = r.value; },
          function () { out.total.uv = null; out.errors++; });
      });
      jobs.push(function () {
        return get(app + '-pv-all').then(function (r) { out.total.pv = r.value; },
          function () { out.total.pv = null; out.errors++; });
      });
    }

    out.today = out.rows[out.rows.length - 1] || null;
    out.yday = out.rows[out.rows.length - 2] || null;

    return pool(jobs, 4).then(function () {
      out.ok = !out.errors && hasGet;
      return out;
    });
  }

  /* ---------- 비밀번호 문 ---------- */
  var gateEl = null, gateCb = null, gateTries = 0, gateLockUntil = 0, gateTimer = null;

  var CSS = ''
    + '.usg-bd{position:fixed;inset:0;z-index:9990;display:none;align-items:center;justify-content:center;padding:22px;'
    + 'background:rgba(16,20,28,.55);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}'
    + '.usg-bd.on{display:flex}'
    + '.usg-card{width:100%;max-width:320px;background:var(--card,#fff);color:var(--ink,#1F2430);'
    + 'border:1px solid var(--line,#E8E4DC);border-radius:22px;padding:22px 20px 16px;text-align:center;'
    + 'box-shadow:0 18px 48px rgba(12,16,26,.28);font-family:Pretendard,-apple-system,sans-serif}'
    + '.usg-ico{font-size:26px;line-height:1}'
    + '.usg-card h3{font-family:Jua,Pretendard,sans-serif;font-size:18px;margin:8px 0 2px;letter-spacing:-.01em}'
    + '.usg-sub{font-size:12px;color:var(--muted,#8B8F9A);margin:0 0 14px}'
    + '.usg-pw{width:100%;box-sizing:border-box;padding:13px 12px;border-radius:14px;border:1.5px solid var(--line,#E8E4DC);'
    + 'background:var(--paper,#F7F4EE);color:var(--ink,#1F2430);font-size:19px;font-weight:800;letter-spacing:.14em;'
    + 'text-align:center;font-family:\'JetBrains Mono\',monospace;outline:none}'
    + '.usg-pw:focus{border-color:var(--usg-accent,var(--accent,#3B5BDB))}'
    + '.usg-err{min-height:16px;font-size:11.5px;font-weight:700;color:var(--usg-danger,var(--red,#E03131));margin:7px 0 0}'
    + '.usg-btns{display:flex;gap:8px;margin-top:6px}'
    + '.usg-b{flex:1;padding:11px 8px;border-radius:13px;border:1.5px solid var(--line,#E8E4DC);background:var(--card,#fff);'
    + 'color:var(--ink,#1F2430);font-weight:800;font-size:13.5px;font-family:inherit;cursor:pointer}'
    + '.usg-b.primary{background:var(--usg-accent,var(--accent,#3B5BDB));border-color:var(--usg-accent,var(--accent,#3B5BDB));color:#fff}'
    + '.usg-b:disabled{opacity:.45}'
    + '.usg-shake{animation:usgShake .3s}'
    + '@keyframes usgShake{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}';

  function ensureGate() {
    if (gateEl) return gateEl;
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);

    var bd = document.createElement('div');
    bd.className = 'usg-bd';
    bd.innerHTML = ''
      + '<div class="usg-card" role="dialog" aria-modal="true" aria-labelledby="usgTitle">'
      + '  <div class="usg-ico">🔒</div>'
      + '  <h3 id="usgTitle">사용 현황</h3>'
      + '  <p class="usg-sub">관리자 비밀번호를 입력해 주세요.</p>'
      + '  <input class="usg-pw" type="password" inputmode="text" autocomplete="off" maxlength="12" aria-label="관리자 비밀번호">'
      + '  <p class="usg-err" role="alert"></p>'
      + '  <div class="usg-btns">'
      + '    <button type="button" class="usg-b" data-usg="cancel">취소</button>'
      + '    <button type="button" class="usg-b primary" data-usg="ok">열기</button>'
      + '  </div>'
      + '</div>';
    document.body.appendChild(bd);
    gateEl = bd;

    var input = bd.querySelector('.usg-pw');
    var err = bd.querySelector('.usg-err');
    var okBtn = bd.querySelector('[data-usg="ok"]');
    var submitting = false;

    function hash(s) { var t = 0; for (var i = 0; i < s.length; i++) t = (t * 31 + s.charCodeAt(i)) >>> 0; return t; }
    function fail(msg) {
      err.textContent = msg;
      input.value = '';
      bd.querySelector('.usg-card').classList.remove('usg-shake');
      void bd.offsetWidth;
      bd.querySelector('.usg-card').classList.add('usg-shake');
      input.focus();
    }
    function close() {
      bd.classList.remove('on');
      input.value = '';
      err.textContent = '';
      if (gateTimer) { clearInterval(gateTimer); gateTimer = null; }
      gateCb = null;
      document.body.style.overflow = '';
    }
    function tickLock() {
      var left = Math.ceil((gateLockUntil - Date.now()) / 1000);
      if (left <= 0) {
        if (gateTimer) { clearInterval(gateTimer); gateTimer = null; }
        okBtn.disabled = false; input.disabled = false;
        err.textContent = '';
        return;
      }
      okBtn.disabled = true; input.disabled = true;
      err.textContent = '잠시 후 다시 시도해 주세요 (' + left + '초)';
    }
    /* 비밀번호는 서버(Worker)에서 확인한다. 서버에 연결하지 못할 때만 예전 4자리 비밀번호 해시로 확인. */
    function verifyPin(v) {
      if (!window.fetch) return Promise.resolve(hash(v) === PW_HASH);
      return workerReq('/admin/auth', 'POST', { pin: v }).then(function (r) {
        return !!(r && r.ok && r.data && r.data.ok);
      }, function () {
        return hash(v) === PW_HASH;
      });
    }
    function submit() {
      if (Date.now() < gateLockUntil) { tickLock(); return; }
      if (submitting) return;
      var v = String(input.value || '').trim();
      if (!v) { fail('비밀번호를 입력해 주세요.'); return; }
      submitting = true; okBtn.disabled = true;
      verifyPin(v).then(function (ok) {
        submitting = false; okBtn.disabled = false;
        if (ok) {
          var cb = gateCb;
          close();
          if (typeof cb === 'function') { try { cb(v); } catch (e) {} }
          return;
        }
        gateTries++;
        if (gateTries >= LOCK_TRIES) {
          gateTries = 0;
          gateLockUntil = Date.now() + LOCK_MS;
          input.value = '';
          if (!gateTimer) gateTimer = setInterval(tickLock, 500);
          tickLock();
          return;
        }
        fail('비밀번호가 맞지 않아요. (' + gateTries + '/' + LOCK_TRIES + ')');
      });
    }

    bd.addEventListener('click', function (e) {
      if (e.target === bd) close();
      var b = e.target.closest('[data-usg]');
      if (!b) return;
      if (b.getAttribute('data-usg') === 'cancel') close();
      else submit();
    });
    input.addEventListener('input', function () {
      input.value = String(input.value).replace(/\s+/g, '').slice(0, 12);
      err.textContent = '';
    });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    return bd;
  }

  function askPassword(cb) {
    var bd = ensureGate();
    if (Date.now() < gateLockUntil) {
      bd.classList.add('on');
      var okBtn = bd.querySelector('[data-usg="ok"]');
      var input = bd.querySelector('.usg-pw');
      okBtn.disabled = true; input.disabled = true;
      if (!gateTimer) gateTimer = setInterval(function () {
        var left = Math.ceil((gateLockUntil - Date.now()) / 1000);
        if (left <= 0) {
          clearInterval(gateTimer); gateTimer = null;
          okBtn.disabled = false; input.disabled = false;
          bd.querySelector('.usg-err').textContent = '';
        } else {
          bd.querySelector('.usg-err').textContent = '잠시 후 다시 시도해 주세요 (' + left + '초)';
        }
      }, 500);
      return;
    }
    gateCb = cb;
    bd.classList.add('on');
    document.body.style.overflow = 'hidden';
    var input2 = bd.querySelector('.usg-pw');
    input2.disabled = false;
    bd.querySelector('[data-usg="ok"]').disabled = false;
    bd.querySelector('.usg-err').textContent = '';
    input2.value = '';
    setTimeout(function () { try { input2.focus(); } catch (e) {} }, 60);
  }

  /* ---------- Cloudflare Worker 사용자·관리자 API ---------- */
  var WORKER_API = 'https://supervoca-api.jnsarah.workers.dev';
  function getUid() {
    var id = lsGet('sb_uid');
    if (!id) {
      id = 'u_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
      lsSet('sb_uid', id);
    }
    return id;
  }
  function getUserName() { return String(lsGet('sb_uname') || '').trim(); }
  function setUserName(n) { lsSet('sb_uname', String(n || '').trim().slice(0, 40)); }
  /* 가입 게이트에서 실명 확인에 동의한 기록(이 기기에만 저장). 다음 /track 요청에 실어 보낸다. */
  function setRealNameConsent() { lsSet('sb_real_consent', new Date().toISOString()); }
  function hasRealNameConsent() { return !!lsGet('sb_real_consent'); }
  function workerReq(path, method, body, pin, opt) {
    var headers = { 'Content-Type': 'application/json' };
    if (pin) headers['X-Admin-Pin'] = pin;
    var o = { method: method || 'GET', mode: 'cors', cache: 'no-store', headers: headers };
    if (body !== undefined) o.body = JSON.stringify(body);
    if (opt && opt.keepalive) o.keepalive = true;
    return fetch(WORKER_API + path, o).then(function (r) {
      return r.json().then(function (j) { return { status: r.status, ok: r.ok, data: j }; });
    });
  }
  function trackUser(name) {
    var uid = getUid();
    var nm = String(name || getUserName() || '이름 없음').trim();
    var body = { uid: uid, name: nm };
    if (hasRealNameConsent()) body.realNameConsent = true;
    return workerReq('/track', 'POST', body).then(function (r) { return r.data; });
  }
  function adminUsers(pin) { return workerReq('/admin/users', 'GET', undefined, pin).then(function (r) { return r.data; }); }
  function adminSignups(pin) { return workerReq('/admin/signups', 'GET', undefined, pin).then(function (r) { return r.data; }); }
  function adminMode(pin, mode) { return workerReq('/admin/mode', 'POST', { mode: mode }, pin).then(function (r) { return r.data; }); }
  function adminUser(pin, uid, patch) {
    var body = Object.assign({ uid: uid }, patch || {});
    return workerReq('/admin/user', 'POST', body, pin).then(function (r) { return r.data; });
  }
  function sendContact(name, replyTo, message) {
    return workerReq('/contact', 'POST', { uid: getUid(), name: name || getUserName() || '이름 없음', replyTo: replyTo || '', message: message || '' }).then(function (r) { return r.data; });
  }
  function getContactInfo() { return workerReq('/', 'GET').then(function (r) { return r.data; }); }
  function adminInbox(pin) { return workerReq('/admin/inbox', 'GET', undefined, pin).then(function (r) { return r.data; }); }
  function adminSaveInbox(pin, data) { return workerReq('/admin/inbox', 'POST', data || {}, pin).then(function (r) { return r.data; }); }

  /* ---------- 관리자 비밀번호 확인·변경, 학생별 수업 현황, 공지·메시지 ---------- */
  function adminAuth(pin) { return workerReq('/admin/auth', 'POST', { pin: pin || '' }).then(function (r) { return r.data; }); }
  function adminSetPin(pin, newPin) { return workerReq('/admin/pin', 'POST', { newPin: newPin }, pin).then(function (r) { return r.data; }); }
  function adminProgress(pin) { return workerReq('/admin/progress', 'GET', undefined, pin).then(function (r) { return r.data; }); }
  function adminNotices(pin) { return workerReq('/admin/notices', 'GET', undefined, pin).then(function (r) { return r.data; }); }
  function adminSaveNotice(pin, body) { return workerReq('/admin/notice', 'POST', body || {}, pin).then(function (r) { return r.data; }); }
  function adminDeleteNotice(pin, body) { return workerReq('/admin/notice/delete', 'POST', body || {}, pin).then(function (r) { return r.data; }); }
  function getNotices(uid) { return workerReq('/notices?uid=' + encodeURIComponent(uid || getUid()), 'GET').then(function (r) { return r.data; }); }

  /* ---------- 학습 현황 요약(이 기기의 학습 기록 → 서버로 올리기) ----------
     · sb2_log_YYYY-MM-DD(학습·오답 단어), sb2_wlog_YYYY-MM-DD(외운 단어), sb2_wgoal_YYYY-MM-DD(목표 달성)
     · sv_day_YYYY-MM-DD(study-logger.js 가 합쳐 둔 화면·유형별 시간·시도·정답)
     를 날짜별로 합쳐 최근 60일을 보낸다. 다른 기기 진도는 이 기기에 없으므로 이 기기 기록만 올라간다. */
  function parseJson(s) { try { var o = JSON.parse(s); return (o && typeof o === 'object') ? o : null; } catch (e) { return null; } }
  function buildProgress() {
    var days = {};
    var DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
    function ent(d) { return days[d] || (days[d] = {}); }
    var n = 0;
    try { n = window.localStorage.length; } catch (e) { n = 0; }
    for (var i = 0; i < n; i++) {
      var k = '';
      try { k = window.localStorage.key(i) || ''; } catch (e) { continue; }
      if (k.indexOf('sb2_log_') === 0) {
        var d0 = k.slice(8); if (!DAY_RE.test(d0)) continue;
        var v0 = parseJson(lsGet(k)); if (!v0) continue;
        var sc = (v0.s && typeof v0.s === 'object') ? Object.keys(v0.s).length : 0;
        var wobj = (v0.w && typeof v0.w === 'object') ? v0.w : {};
        var wids = Object.keys(wobj), wt = 0;
        for (var j = 0; j < wids.length; j++) wt += (+wobj[wids[j]] || 0);
        if (!sc && !wids.length) continue;
        var e0 = ent(d0);
        if (sc) e0.s = sc;
        if (wids.length) { e0.wr = wids.length; e0.wn = wt; }
      } else if (k.indexOf('sb2_wlog_') === 0) {
        var d1 = k.slice(9); if (!DAY_RE.test(d1)) continue;
        var v1 = parseJson(lsGet(k)); if (!v1) continue;
        var c1 = Object.keys(v1).length;
        if (c1) ent(d1).w = c1;
      } else if (k.indexOf('sb2_wgoal_') === 0) {
        var d2 = k.slice(10); if (!DAY_RE.test(d2)) continue;
        ent(d2).goal = 1;
      } else if (k.indexOf('sv_day_') === 0) {
        var d3 = k.slice(7); if (!DAY_RE.test(d3)) continue;
        var v3 = parseJson(lsGet(k)); if (!v3) continue;
        var e3 = ent(d3);
        e3.sec = Math.round(+v3.sec || 0);
        e3.att = Math.round(+v3.att || 0);
        e3.corr = Math.round(+v3.corr || 0);
        if (v3.views && typeof v3.views === 'object') e3.views = v3.views;
        if (v3.cats && typeof v3.cats === 'object') e3.cats = v3.cats;
        if (v3.weak && typeof v3.weak === 'object') e3.weak = v3.weak;
      }
    }
    var dates = Object.keys(days).sort().slice(-60);
    var out = {};
    for (var x = 0; x < dates.length; x++) {
      var d = dates[x], o = days[d];
      if (o.s || o.w || o.wr || o.sec || o.att) out[d] = o;
    }
    return {
      v: 2,
      level: String(lsGet('sb2_app_level') || '').slice(0, 12),
      xp: Math.max(0, Math.round(+(lsGet('sb2_lg_xp') || 0) || 0)),
      coin: Math.max(0, Math.round(+(lsGet('sb2_coin') || 0) || 0)),
      days: out
    };
  }
  var progressBusy = false, progressSig = '';
  function syncProgress(force, keepalive) {
    if (progressBusy || !window.fetch) return Promise.resolve(false);
    var nm = getUserName();
    if (!nm) return Promise.resolve(false);
    var data = buildProgress();
    var sig = JSON.stringify(data);
    if (!force && sig === progressSig) return Promise.resolve(false);
    progressBusy = true;
    return workerReq('/progress', 'POST', { uid: getUid(), name: nm, data: data }, undefined, { keepalive: !!keepalive }).then(function (r) {
      progressBusy = false;
      if (r && r.ok && r.data && r.data.ok) { progressSig = sig; return true; }
      return false;
    }, function () { progressBusy = false; return false; });
  }

  /* ---------- 작은 도우미 ---------- */
  function num(n) { return n == null ? '–' : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function shortDate(dateStr) { var p = dateStr.split('-'); return (+p[1]) + '/' + (+p[2]); }

  window.UsageStats = {
    ns: NS, track: track, load: load, askPassword: askPassword,
    kstDate: kstDate, kstStamp: kstStamp, weekdayKo: weekdayKo,
    num: num, shortDate: shortDate,
    workerApi: WORKER_API, getUid: getUid, getUserName: getUserName, setUserName: setUserName,
    setRealNameConsent: setRealNameConsent, hasRealNameConsent: hasRealNameConsent,
    trackUser: trackUser, adminUsers: adminUsers, adminSignups: adminSignups, adminMode: adminMode, adminUser: adminUser,
    sendContact: sendContact, getContactInfo: getContactInfo, adminInbox: adminInbox, adminSaveInbox: adminSaveInbox,
    adminAuth: adminAuth, adminSetPin: adminSetPin, adminProgress: adminProgress,
    adminNotices: adminNotices, adminSaveNotice: adminSaveNotice, adminDeleteNotice: adminDeleteNotice,
    getNotices: getNotices, buildProgress: buildProgress, syncProgress: syncProgress
  };

  /* 학습 현황 자동 올리기: 2분마다 바뀐 기록이 있으면 올리고, 화면을 닫을 때도 올린다 */
  try { setInterval(function () { try { syncProgress(false); } catch (e) {} }, 120000); } catch (e) {}
  try { window.addEventListener('pagehide', function () { try { syncProgress(true, true); } catch (e) {} }); } catch (e) {}
})();
