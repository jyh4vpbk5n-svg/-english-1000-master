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
    + 'background:var(--paper,#F7F4EE);color:var(--ink,#1F2430);font-size:22px;font-weight:800;letter-spacing:.42em;'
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
      + '  <p class="usg-sub">관리자 비밀번호 4자리를 입력해 주세요.</p>'
      + '  <input class="usg-pw" type="password" inputmode="numeric" autocomplete="off" maxlength="4" aria-label="비밀번호 4자리">'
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
    function submit() {
      if (Date.now() < gateLockUntil) { tickLock(); return; }
      var v = String(input.value || '').trim();
      if (hash(v) === PW_HASH) {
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
    }

    bd.addEventListener('click', function (e) {
      if (e.target === bd) close();
      var b = e.target.closest('[data-usg]');
      if (!b) return;
      if (b.getAttribute('data-usg') === 'cancel') close();
      else submit();
    });
    input.addEventListener('input', function () {
      input.value = String(input.value).replace(/[^0-9]/g, '').slice(0, 4);
      err.textContent = '';
      if (input.value.length === 4) setTimeout(submit, 120);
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
  function workerReq(path, method, body, pin) {
    var headers = { 'Content-Type': 'application/json' };
    if (pin) headers['X-Admin-Pin'] = pin;
    var opt = { method: method || 'GET', mode: 'cors', cache: 'no-store', headers: headers };
    if (body !== undefined) opt.body = JSON.stringify(body);
    return fetch(WORKER_API + path, opt).then(function (r) {
      return r.json().then(function (j) { return { status: r.status, ok: r.ok, data: j }; });
    });
  }
  function trackUser(name) {
    var uid = getUid();
    var nm = String(name || getUserName() || '이름 없음').trim();
    return workerReq('/track', 'POST', { uid: uid, name: nm }).then(function (r) { return r.data; });
  }
  function adminUsers(pin) { return workerReq('/admin/users', 'GET', undefined, pin).then(function (r) { return r.data; }); }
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

  /* ---------- 작은 도우미 ---------- */
  function num(n) { return n == null ? '–' : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function shortDate(dateStr) { var p = dateStr.split('-'); return (+p[1]) + '/' + (+p[2]); }

  window.UsageStats = {
    ns: NS, track: track, load: load, askPassword: askPassword,
    kstDate: kstDate, kstStamp: kstStamp, weekdayKo: weekdayKo,
    num: num, shortDate: shortDate,
    workerApi: WORKER_API, getUid: getUid, getUserName: getUserName, setUserName: setUserName,
    trackUser: trackUser, adminUsers: adminUsers, adminMode: adminMode, adminUser: adminUser,
    sendContact: sendContact, getContactInfo: getContactInfo, adminInbox: adminInbox, adminSaveInbox: adminSaveInbox
  };
})();
