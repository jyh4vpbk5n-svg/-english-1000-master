/* ============================================================
   Daily Bread Atlas — 인물 이동 지도 · 원형 인물 관계도 UI
   ============================================================ */
(function () {
  'use strict';

  var D = window.DB_ATLAS || {};
  var TYPES = D.types || {};
  var TYPE_ORDER = D.typeOrder || Object.keys(TYPES);
  var JOURNEYS = D.journeys || [];
  var PEOPLE = D.people || {};
  var EDGES = D.edges || [];
  var LAND = window.DB_ATLAS_LAND || [];

  function $(s, el) { return (el || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function byId(id) { return document.getElementById(id); }

  /* ---------------- 인덱스 ---------------- */
  var J_BY = {};
  JOURNEYS.forEach(function (j) { J_BY[j.id] = j; });

  var NB = {};   // NB[id] = [{id, type, label}]
  Object.keys(PEOPLE).forEach(function (id) { NB[id] = []; });
  EDGES.forEach(function (e) {
    var a = e[0], b = e[1], t = e[2], la = e[3], lb = e[4];
    if (!NB[a]) NB[a] = [];
    if (!NB[b]) NB[b] = [];
    NB[a].push({ id: b, type: t, label: la });
    NB[b].push({ id: a, type: t, label: lb });
  });

  function bookLabel(bookNr, ch) {
    var books = window.BOOKS || [];
    var b = null;
    for (var i = 0; i < books.length; i++) if (books[i].nr === bookNr) { b = books[i]; break; }
    var unit = (bookNr === 19) ? '편' : '장';
    return (b ? b.ko : '') + ' ' + ch + unit;
  }

  /* ---------------- 상태 ---------------- */
  var state = {
    open: false,
    tab: 'map',
    mapJourney: 'paul',
    graphCenter: 'david',
    graphHist: [],
    big: { map: false, graph: false },
    scrollBack: 0,
    ready: false
  };

  /* ============================================================
     1. 열기 / 닫기 · 탭
     ============================================================ */
  function open() {
    if (state.open) return;
    state.open = true;
    state.scrollBack = window.scrollY || window.pageYOffset || 0;
    document.body.classList.add('atlas-open');
    var view = byId('atlasView');
    view.hidden = false;
    var btn = byId('btnAtlas');
    if (btn) { btn.classList.add('on'); btn.setAttribute('aria-pressed', 'true'); }
    try { if (!history.state || !history.state.dbAtlas) history.pushState({ dbAtlas: 1 }, ''); } catch (e) {}
    window.scrollTo(0, 0);
    showTab(state.tab, true);
  }

  function close(silent) {
    if (!state.open) return;
    exitBig('map', true); exitBig('graph', true);
    state.open = false;
    document.body.classList.remove('atlas-open');
    byId('atlasView').hidden = true;
    var btn = byId('btnAtlas');
    if (btn) { btn.classList.remove('on'); btn.setAttribute('aria-pressed', 'false'); }
    hideSuggest();
    window.scrollTo(0, state.scrollBack || 0);
    if (!silent) {
      try { if (history.state && history.state.dbAtlas) history.back(); } catch (e) {}
    }
  }

  function isOpen() { return state.open; }

  function showTab(tab, skipScroll) {
    if (state.big.map || state.big.graph) { exitBig('map', true); exitBig('graph', true); }
    state.tab = tab;
    var isMap = tab === 'map';
    var tm = byId('atlTabMap'), tg = byId('atlTabGraph');
    if (tm) { tm.classList.toggle('on', isMap); tm.setAttribute('aria-selected', isMap ? 'true' : 'false'); }
    if (tg) { tg.classList.toggle('on', !isMap); tg.setAttribute('aria-selected', !isMap ? 'true' : 'false'); }
    byId('atlPaneMap').hidden = !isMap;
    byId('atlPaneGraph').hidden = isMap;
    if (isMap) {
      renderPeopleChips();
      drawCurrentJourney();
    } else {
      renderGraph(state.graphCenter);
    }
  }

  /* ============================================================
     2. 검색
     ============================================================ */
  var IDX = null;
  function buildIndex() {
    if (IDX) return IDX;
    IDX = {};
    Object.keys(PEOPLE).forEach(function (id) {
      var p = PEOPLE[id];
      IDX[id] = {
        id: id, ko: p.ko, role: p.role || '',
        names: [p.ko].concat(p.alias || []),
        hay: [p.ko, p.role || '', p.intro || ''].concat(p.alias || []).join(' ').toLowerCase(),
        coreHay: [p.ko, p.role || ''].concat(p.alias || []).join(' ').toLowerCase(),
        graph: true, journey: !!J_BY[id]
      };
    });
    JOURNEYS.forEach(function (j) {
      var e = IDX[j.id];
      if (!e) {
        e = IDX[j.id] = { id: j.id, ko: j.ko, role: j.role || '', names: [], hay: '', coreHay: '', graph: false, journey: true };
      }
      e.journey = true;
      e.names = e.names.concat([j.ko, j.en || ''], j.alias || [], [j.role || '']);
      var stopTxt = j.stops.map(function (s) { return s.place + ' ' + s.event + ' ' + s.ref; }).join(' ');
      e.hay = (e.hay + ' ' + [j.ko, j.en || '', j.role || '', j.intro || ''].concat(j.alias || []).concat([stopTxt]).join(' ')).toLowerCase();
      e.coreHay = (e.coreHay + ' ' + [j.ko, j.en || '', j.role || ''].concat(j.alias || []).join(' ')).toLowerCase();
    });
    return IDX;
  }

  function search(q) {
    var idx = buildIndex();
    var s = String(q || '').trim().toLowerCase();
    if (!s) return [];
    var toks = s.split(/\s+/).filter(Boolean);
    var out = [];
    Object.keys(idx).forEach(function (id) {
      var e = idx[id];
      var ok = toks.every(function (t) { return e.hay.indexOf(t) >= 0; });
      if (!ok) return;
      var score = 0;
      var ns = e.names.map(function (n) { return String(n || '').toLowerCase(); });
      if (ns.some(function (n) { return n === s; })) score = 1;
      else if (ns.some(function (n) { return n.indexOf(s) === 0; })) score = 2;
      else if (e.ko.toLowerCase().indexOf(s) >= 0) score = 3;
      else if (ns.some(function (n) { return n.indexOf(s) >= 0; })) score = 4;
      else score = 5;
      out.push({ e: e, score: score });
    });
    out.sort(function (a, b) { return a.score - b.score || a.e.ko.localeCompare(b.e.ko, 'ko'); });
    return out.slice(0, 8).map(function (x) { return x.e; });
  }

  function hideSuggest() {
    var s = byId('atlSuggest'); var inp = byId('atlSearch');
    if (s) { s.hidden = true; s.innerHTML = ''; }
    if (inp) inp.setAttribute('aria-expanded', 'false');
  }

  function renderSuggest(q) {
    var box = byId('atlSuggest'); var inp = byId('atlSearch');
    var list = search(q);
    var clearBtn = byId('atlSearchClear');
    if (clearBtn) clearBtn.hidden = !q;
    if (!String(q || '').trim()) { hideSuggest(); return; }
    if (!list.length) {
      box.innerHTML = '<div class="atl-sr-empty">찾는 인물이 없어요. 다른 이름이나 지명으로 찾아보세요.</div>';
      box.hidden = false; inp.setAttribute('aria-expanded', 'true');
      return;
    }
    box.innerHTML = list.map(function (e) {
      var badges = '';
      if (e.journey) badges += '<i class="b map">지도</i>';
      if (e.graph) badges += '<i class="b graph">관계도</i>';
      return '<button type="button" class="atl-sr" role="option" data-id="' + esc(e.id) + '">' +
        '<span class="atl-sr-name">' + esc(e.ko) + '</span>' +
        '<span class="atl-sr-role">' + esc(e.role) + '</span>' +
        '<span class="atl-sr-badges">' + badges + '</span></button>';
    }).join('');
    box.hidden = false;
    inp.setAttribute('aria-expanded', 'true');
  }

  function chooseEntity(id) {
    var e = buildIndex()[id];
    if (!e) return;
    var inp = byId('atlSearch');
    var q = (inp && inp.value ? inp.value : '').trim().toLowerCase();
    var toks = q.split(/\s+/).filter(Boolean);
    var coreHit = !toks.length || toks.every(function (t) { return (e.coreHay || '').indexOf(t) >= 0; });
    hideSuggest();
    if (inp) { inp.value = ''; }
    var cb = byId('atlSearchClear'); if (cb) cb.hidden = true;
    /* 지명·사건으로 찾았고 여정이 있으면 지도를 먼저 보여 준다 */
    if (e.journey && !coreHit) { state.mapJourney = id; showTab('map'); window.scrollTo(0, 0); return; }
    if (state.tab === 'map') {
      if (e.journey) { state.mapJourney = id; showTab('map'); window.scrollTo(0, 0); return; }
      state.graphHist = []; state.graphCenter = id; showTab('graph'); window.scrollTo(0, 0); return;
    }
    if (e.graph) { state.graphHist = []; state.graphCenter = id; showTab('graph'); window.scrollTo(0, 0); return; }
    state.mapJourney = id; showTab('map'); window.scrollTo(0, 0);
  }

  /* ============================================================
     3. 인물 이동 지도 (Leaflet)
     ============================================================ */
  var M = { map: null, route: null, pin: null, tiles: null, stage: 0, clusters: [], display: [], selected: 0, bounds: null, pendingFocus: 0, failNote: '' };

  function ensureMap() {
    if (M.map) { return M.map; }
    var el = byId('atlMap');
    if (!window.L) {
      el.innerHTML = '<div class="atl-nomap"><b>🗺️ 지도를 불러오지 못했어요</b><span>인터넷 연결을 확인해 주세요. 아래 여정 목록은 그대로 볼 수 있습니다.</span></div>';
      return null;
    }
    try {
      var map = L.map('atlMap', {
        zoomControl: true, attributionControl: true, zoomSnap: 0.25,
        minZoom: 2, maxZoom: 12
      }).setView([31.78, 35.23], 6);
      M.map = map;

      /* 외부 타일이 안 될 때를 대비한 육지 스케치 바탕 (타일 아래 레이어) */
      map.createPane('atlBase');
      map.getPane('atlBase').style.zIndex = 150;
      map.getPane('atlBase').style.pointerEvents = 'none';
      LAND.forEach(function (ring) {
        var ll = ring.map(function (p) { return [p[1], p[0]]; });
        L.polygon(ll, { pane: 'atlBase', interactive: false, color: '#d9cbac', weight: 1, fillColor: '#f2e8d2', fillOpacity: 1 }).addTo(map);
      });
      L.marker([33.9, 30.6], {
        pane: 'atlBase', interactive: false,
        icon: L.divIcon({ className: 'atl-sea-box', html: '<span class="atl-sea">지중해</span>', iconSize: [0, 0] })
      }).addTo(map);

      addGoogleTiles();
      M.route = L.layerGroup().addTo(map);
      M.pin = L.layerGroup().addTo(map);
      map.on('zoomend', function () {
        layoutMarkers();
        if (M.pendingFocus) { var n = M.pendingFocus; M.pendingFocus = 0; afterZoomFocus(n); }
      });
      map.on('resize', layoutMarkers);
      map.on('click', function () { /* 지도 빈 곳 터치 시 선택 강조만 풀기 */ clearSelection(); });
    } catch (e) {
      M.failNote = String(e && e.message || e);
      el.innerHTML = '<div class="atl-nomap"><b>🗺️ 지도를 그리지 못했어요</b><span>아래 여정 목록은 그대로 볼 수 있습니다.</span></div>';
      return null;
    }
    return M.map;
  }

  function addGoogleTiles() {
    var map = M.map;
    M.stage = 0;
    var g = L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&hl=ko&x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'], maxZoom: 20, attribution: '지도 © Google'
    });
    var fails = 0;
    g.on('tileerror', function () {
      fails++;
      if (fails >= 4 && M.stage === 0) {
        M.stage = 1;
        try { map.removeLayer(g); } catch (e) {}
        addCartoTiles();
      }
    });
    g.addTo(map);
    M.tiles = g;
  }

  function addCartoTiles() {
    var map = M.map;
    var c = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      subdomains: ['a', 'b', 'c', 'd'], maxZoom: 20, attribution: '© OpenStreetMap © CARTO'
    });
    var fails = 0;
    c.on('tileerror', function () {
      fails++;
      if (fails >= 4 && M.stage === 1) {
        M.stage = 2;
        try { map.removeLayer(c); } catch (e) {}
        var n = byId('atlTileNote');
        if (n) { n.hidden = false; }
      }
    });
    c.addTo(map);
    M.tiles = c;
  }

  function clearSelection() {
    M.selected = 0;
    Array.prototype.forEach.call(document.querySelectorAll('.atl-mk.sel'), function (el) { el.classList.remove('sel'); });
    Array.prototype.forEach.call(document.querySelectorAll('.atl-stop.sel'), function (li) { li.classList.remove('sel'); });
  }
  function highlightSelection() {
    if (!M.selected) return;
    M.display.forEach(function (g) { if (g.el && g.nums.indexOf(M.selected) >= 0) g.el.classList.add('sel'); });
    Array.prototype.forEach.call(document.querySelectorAll('.atl-stop'), function (li) {
      if (+li.dataset.n === M.selected) li.classList.add('sel');
    });
  }

  var LAST_J = null;
  function drawCurrentJourney() {
    var j = J_BY[state.mapJourney] || JOURNEYS[0];
    if (!j) return;
    LAST_J = j;
    byId('atlMapName').textContent = j.ko;
    byId('atlMapRole').textContent = j.role || '';
    byId('atlMapIntro').textContent = j.intro || '';
    renderStopList(j);
    var map = ensureMap();
    if (!map) return;
    setTimeout(function () { map.invalidateSize(); renderJourneyOnMap(j); }, 30);
  }

  function renderJourneyOnMap(j) {
    var map = M.map;
    if (!map) return;
    if (M.route) M.route.clearLayers();
    M.clusters = [];
    M.selected = 0;
    var byPlace = {};
    j.stops.forEach(function (s) {
      var c = byPlace[s.place];
      if (!c) {
        c = byPlace[s.place] = { place: s.place, lat: s.lat, lng: s.lng, nums: [], stops: [] };
        M.clusters.push(c);
      }
      c.nums.push(s.n);
      c.stops.push(s);
    });

    /* 점선 이동 경로 + 화살촉 */
    for (var i = 0; i < j.stops.length - 1; i++) {
      var a = j.stops[i], b = j.stops[i + 1];
      if (a.place === b.place) continue;
      var seg = [[a.lat, a.lng], [b.lat, b.lng]];
      L.polyline(seg, { color: '#9a5a44', weight: 2.4, opacity: 0.8, dashArray: '1 8', lineCap: 'round', interactive: false }).addTo(M.route);
      var dLat = Math.abs(a.lat - b.lat), dLng = Math.abs(a.lng - b.lng);
      if (dLat + dLng < 0.025) continue;
      var deg = bearing(a, b);
      var f = 0.62;
      var al = a.lat + (b.lat - a.lat) * f, ag = a.lng + (b.lng - a.lng) * f;
      L.marker([al, ag], {
        interactive: false, keyboard: false,
        icon: L.divIcon({
          className: 'atl-arrow',
          html: '<div class="atl-arrow-in" style="transform:translate(-50%,-50%) rotate(' + deg.toFixed(1) + 'deg)"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.2 L10.7 10.5 L1.3 10.5 Z" fill="#9a5a44"/></svg></div>',
          iconSize: [0, 0]
        })
      }).addTo(M.route);
    }

    /* 같은 지명은 이미 한 묶음(M.clusters) — 실제 마커는 layoutMarkers()가 그린다 */
    M.bounds = L.latLngBounds(j.stops.map(function (s) { return [s.lat, s.lng]; }));
    M.pendingFocus = 0;
    fitMapBounds(9.2);
    layoutMarkers();
    setTimeout(layoutMarkers, 120);
  }

  /* 화면상 거리가 가까운 번호 마커는 하나로 묶고(merged), 이름표는 겹치지 않게 솎아 낸다 */
  function layoutMarkers() {
    if (!M.map || !M.pin) return;
    var map = M.map;
    var mapEl = byId('atlMap');
    var zoom = map.getZoom();
    var small = zoom < 5.8;
    if (mapEl) mapEl.classList.toggle('zlo', small);
    var TH = small ? 25 : 30;

    var groups = [];
    M.clusters.forEach(function (c) {
      var pt = map.latLngToContainerPoint([c.lat, c.lng]);
      var hit = null;
      for (var i = 0; i < groups.length; i++) {
        var g = groups[i];
        if (Math.hypot(g.pt.x - pt.x, g.pt.y - pt.y) < TH) { hit = g; break; }
      }
      if (!hit) { hit = { pt: pt, clusters: [] }; groups.push(hit); }
      hit.clusters.push(c);
    });
    groups.forEach(function (g) {
      var la = 0, ln = 0;
      g.clusters.forEach(function (c) { la += c.lat; ln += c.lng; });
      g.lat = la / g.clusters.length; g.lng = ln / g.clusters.length;
      g.nums = []; g.names = [];
      g.clusters.forEach(function (c) {
        c.nums.forEach(function (x) { g.nums.push(x); });
        if (c.place && g.names.indexOf(c.place) < 0) g.names.push(c.place);
      });
    });

    M.pin.clearLayers();
    M.display = groups;
    groups.forEach(function (g) {
      var dot = g.nums.join('·');
      var joined = g.names.join('·');
      var label = g.names.length === 1 ? g.names[0] : (joined.length <= 11 ? joined : g.names[0] + ' 외 ' + (g.names.length - 1) + '곳');
      var mk = L.marker([g.lat, g.lng], {
        keyboard: false,
        icon: L.divIcon({
          className: 'atl-mk' + (g.clusters.length > 1 ? ' merged' : ''),
          html: '<span class="atl-mk-dot">' + esc(dot) + '</span><span class="atl-mk-name">' + esc(label) + '</span>',
          iconSize: [0, 0]
        })
      }).addTo(M.pin);
      mk.on('click', function (ev) {
        if (ev && ev.originalEvent) { try { L.DomEvent.stopPropagation(ev.originalEvent); } catch (e) {} }
        onGroupClick(g);
      });
      g.marker = mk;
    });

    /* 이름표 충돌 검사용 실제 크기 재기 */
    var cont = map.getContainer().getBoundingClientRect();
    var w = map.getSize().x, h = map.getSize().y;
    groups.forEach(function (g) {
      g.el = g.marker.getElement();
      if (!g.el) return;
      g.dotEl = g.el.querySelector('.atl-mk-dot');
      g.labelEl = g.el.querySelector('.atl-mk-name');
      var dr = g.dotEl.getBoundingClientRect();
      g.dotBox = { x1: dr.left - cont.left, x2: dr.right - cont.left, y1: dr.top - cont.top, y2: dr.bottom - cont.top };
      var lr = g.labelEl.getBoundingClientRect();
      g.labW = Math.max(20, lr.width || (g.labelEl.textContent.length * 12.5));
      g.labH = 19;
    });
    function hitBox(a, b) { return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1; }
    var placed = [];
    var order = groups.slice().sort(function (a, b) { return a.nums[0] - b.nums[0]; });
    order.forEach(function (g) {
      if (!g.el || !g.dotEl) return;
      var isSel = M.selected && g.nums.indexOf(M.selected) >= 0;
      var prefH = g.pt.x > w * 0.60 ? 'left' : 'right';
      var otherH = prefH === 'left' ? 'right' : 'left';
      var labW = g.labW + 2;
      var hh = 7.6;   // 라벨 충돌 판정은 세로로 살짝 여유를 둔 상자
      var boxes = {
        right: { x1: g.pt.x + 16, x2: g.pt.x + 16 + labW, y1: g.pt.y - hh, y2: g.pt.y + hh },
        left:  { x1: g.pt.x - 16 - labW, x2: g.pt.x - 16, y1: g.pt.y - hh, y2: g.pt.y + hh },
        top:   { x1: g.pt.x - labW / 2, x2: g.pt.x + labW / 2, y1: g.pt.y - 16 - 15, y2: g.pt.y - 16 },
        bottom:{ x1: g.pt.x - labW / 2, x2: g.pt.x + labW / 2, y1: g.pt.y + 16, y2: g.pt.y + 16 + 15 }
      };
      var sides = [prefH, otherH, 'top', 'bottom'];
      function bad(box) {
        if (box.x1 < 2 || box.x2 > w - 2 || box.y1 < 2 || box.y2 > h - 2) return true;
        for (var i = 0; i < groups.length; i++) {
          var o = groups[i]; if (o === g || !o.dotBox) continue;
          if (hitBox(box, o.dotBox)) return true;
        }
        for (var j = 0; j < placed.length; j++) if (hitBox(box, placed[j])) return true;
        return false;
      }
      var chosen = null;
      if (isSel) chosen = prefH;
      else {
        for (var k = 0; k < sides.length; k++) {
          if (!bad(boxes[sides[k]])) { chosen = sides[k]; break; }
        }
      }
      g.el.classList.remove('left', 'top', 'bottom');
      if (chosen) {
        g.el.classList.add(chosen);
        g.el.classList.remove('nolab');
        placed.push(boxes[chosen]);
      } else {
        g.el.classList.add('nolab');
      }
    });
    highlightSelection();
  }

  function onGroupClick(g) {
    if (g.clusters.length === 1) { focusCluster(g.clusters[0], false); return; }
    if (!M.map) return;
    M.map.flyTo([g.lat, g.lng], Math.min(M.map.getZoom() + 1.9, 10.6), { duration: 0.55 });
  }

  function afterZoomFocus(n) {
    var c = null;
    M.clusters.forEach(function (x) { if (x.nums.indexOf(n) >= 0) c = x; });
    if (!c || !M.map) return;
    focusCluster(c, true, true);
  }

  function fitMapBounds(maxZoom) {
    if (!M.map || !M.bounds) return;
    var big = state.big.map;
    var pad = big ? [40, 40] : [26, 26];
    M.map.fitBounds(M.bounds, { paddingTopLeft: pad, paddingBottomRight: pad, maxZoom: maxZoom || 9.2, animate: false });
  }

  function bearing(a, b) {
    var R = Math.PI / 180;
    var p1 = a.lat * R, p2 = b.lat * R, dl = (b.lng - a.lng) * R;
    var y = Math.sin(dl) * Math.cos(p2);
    var x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    return Math.atan2(y, x) * 180 / Math.PI;
  }

  function focusCluster(c, scroll, keepZoom) {
    clearSelection();
    M.selected = c.nums[0];
    highlightSelection();
    if (M.map && !keepZoom) {
      var z = Math.max(M.map.getZoom(), 7.25);
      try { M.map.flyTo([c.lat, c.lng], Math.min(z, 11), { duration: 0.55 }); } catch (e) { M.map.setView([c.lat, c.lng], Math.min(z, 11)); }
    }
    if (scroll) scrollMapIntoView();
  }

  /* 번호 목록에서 고른 자리가 화면 밖이면 지도 카드를 보이도록 올려 준다 */
  function scrollMapIntoView() {
    var card = byId('atlMapCard');
    if (!card || state.big.map) return;
    var tb = document.querySelector('.topbar');
    var th = tb ? tb.offsetHeight : 0;
    var r = card.getBoundingClientRect();
    if (r.top < th + 6 || r.bottom > window.innerHeight - 4) {
      var y = (window.scrollY || window.pageYOffset || 0) + r.top - th - 8;
      try { window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' }); } catch (e) { window.scrollTo(0, Math.max(0, y)); }
    }
  }

  function focusStopNumber(n) {
    var c = null;
    M.clusters.forEach(function (x) { if (x.nums.indexOf(n) >= 0) c = x; });
    if (!c) return;
    if (!M.map) { M.selected = n; highlightSelection(); return; }
    var g = null;
    M.display.forEach(function (x) { if (x.nums.indexOf(n) >= 0) g = x; });
    if (!g || g.clusters.length === 1) {
      focusCluster(c, true);
    } else {
      /* 여러 곳이 묶여 보이는 자리면 그곳으로 확대해 갈라 놓은 뒤 강조 */
      M.pendingFocus = n;
      M.map.flyTo([g.lat, g.lng], Math.min(M.map.getZoom() + 1.9, 10.6), { duration: 0.55 });
    }
  }

  function renderStopList(j) {
    var ol = byId('atlStops');
    ol.innerHTML = j.stops.map(function (s) {
      var chTx = bookLabel(s.book, s.ch);
      return '<li class="atl-stop" data-n="' + s.n + '">' +
        '<button type="button" class="atl-stop-main" data-n="' + s.n + '" aria-label="' + s.n + '번 ' + esc(s.place) + ' — ' + esc(s.event) + ' (' + esc(s.ref) + ')">' +
          '<span class="atl-num">' + s.n + '</span>' +
          '<span class="atl-stop-body"><span class="atl-line1"><b class="atl-place">' + esc(s.place) + '</b><span class="atl-ref">' + esc(s.ref) + '</span></span>' +
          '<span class="atl-event">' + esc(s.event) + '</span></span>' +
        '</button>' +
        '<button type="button" class="atl-go" data-book="' + s.book + '" data-ch="' + s.ch + '" data-v="' + s.v + '" aria-label="' + esc(chTx) + ' 본문 열기" title="' + esc(chTx) + ' 본문 열기">📖 ' + esc(chTx) + '</button>' +
        '</li>';
    }).join('');
  }

  function renderPeopleChips() {
    var box = byId('atlPeople');
    box.innerHTML = JOURNEYS.map(function (j) {
      var on = j.id === state.mapJourney;
      return '<button type="button" class="atl-chip' + (on ? ' on' : '') + '" data-jid="' + esc(j.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(j.ko) + '</button>';
    }).join('');
    /* 고른 인물 칩이 가로 스크롤 밖에 있으면 가운데로 끌어온다 */
    var act = box.querySelector('.atl-chip.on');
    if (act) {
      var ar = act.getBoundingClientRect(), br = box.getBoundingClientRect();
      if (ar.left < br.left || ar.right > br.right) {
        box.scrollLeft += (ar.left - br.left) - (box.clientWidth - ar.width) / 2;
      }
    }
  }

  function openChapter(book, ch, verse) {
    if (window.DBApp && typeof window.DBApp.openChapter === 'function') {
      window.DBApp.openChapter(book, ch, verse);
    }
  }

  /* ============================================================
     4. 원형 인물 관계도 (SVG)
     ============================================================ */
  var GC = 330, G_OUT = 322, G_R1 = 224, G_R2 = 142, G_RC = 64;
  var gz = { k: 1, tx: 0, ty: 0 };

  function groupNeighbors(id) {
    var list = NB[id] || [];
    var groups = [];
    var used = {};
    TYPE_ORDER.forEach(function (t) {
      var arr = list.filter(function (n) { return n.type === t; });
      if (arr.length) { groups.push({ type: t, items: arr }); used[t] = 1; }
    });
    list.forEach(function (n) {
      if (used[n.type]) return;
      var g = groups.filter(function (x) { return x.type === n.type; })[0];
      if (!g) { g = { type: n.type, items: [] }; groups.push(g); used[n.type] = 1; }
      g.items.push(n);
    });
    return groups;
  }

  function buildGraphSVG(id) {
    var p = PEOPLE[id];
    if (!p) return '';
    var groups = groupNeighbors(id);
    var total = 0;
    groups.forEach(function (g) { total += g.items.length; });
    var parts = [];

    if (!total) {
      parts.push('<circle cx="' + GC + '" cy="' + GC + '" r="' + G_OUT + '" fill="#fbf6e9" stroke="#e5d8bd"/>');
      parts.push(centerSVG(p.ko));
      return parts.join('');
    }

    var cur = 0;
    var sectors = [];
    groups.forEach(function (g) {
      var t = TYPES[g.type] || { ko: g.type, bg: '#f4efe2', ink: '#7b7161', color: '#a8a091', line: '#a8a091', dash: false };
      var span = Math.PI * 2 * g.items.length / total;
      var a0 = cur, a1 = cur + span;
      cur = a1;
      var mid = (a0 + a1) / 2;
      /* 부채꼴 배경 */
      var R = G_OUT;
      var x0 = GC + R * Math.sin(a0), y0 = GC - R * Math.cos(a0);
      var x1 = GC + R * Math.sin(a1), y1 = GC - R * Math.cos(a1);
      var large = (a1 - a0) > Math.PI ? 1 : 0;
      parts.push('<path d="M ' + GC + ' ' + GC + ' L ' + x0.toFixed(1) + ' ' + y0.toFixed(1) + ' A ' + R + ' ' + R + ' 0 ' + large + ' 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' Z" fill="' + t.bg + '" stroke="#fffdf7" stroke-width="1.6"/>');
      /* 경계선 */
      parts.push('<line x1="' + GC + '" y1="' + GC + '" x2="' + x0.toFixed(1) + '" y2="' + y0.toFixed(1) + '" stroke="#fffdf7" stroke-width="1.6" opacity=".85"/>');
      /* 영역 라벨 */
      var lr = G_OUT - 22;
      var lx = GC + lr * Math.sin(mid), ly = GC - lr * Math.cos(mid);
      var lw = t.ko.length * 16 + 18;
      /* 영역 라벨이 그림 밖으로 잘리지 않게 안쪽으로 살짝 당긴다 */
      lx = Math.max(lw / 2 + 8, Math.min(660 - lw / 2 - 8, lx));
      ly = Math.max(17, Math.min(660 - 17, ly));
      parts.push('<g class="atl-sect" aria-hidden="true"><rect x="' + (lx - lw / 2).toFixed(1) + '" y="' + (ly - 11.5).toFixed(1) + '" width="' + lw + '" height="23" rx="11.5" fill="#fffdf7" opacity=".86"/>' +
        '<text x="' + lx.toFixed(1) + '" y="' + (ly + 0.6).toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="15.5" font-weight="800" fill="' + t.ink + '" letter-spacing="-.2">' + esc(t.ko) + '</text></g>');

      /* 주변 인물들 */
      var nodes = [];
      g.items.forEach(function (n, i) {
        var rad = g.items.length === 1 ? 184 : (i % 2 === 0 ? G_R1 : G_R2);
        var a = a0 + span * (i + 0.5) / g.items.length;
        var nx = GC + rad * Math.sin(a), ny = GC - rad * Math.cos(a);
        var np = PEOPLE[n.id] || { ko: n.id, role: '' };
        nodes.push({ n: n, np: np, x: nx, y: ny, a: a, type: t });
      });
      sectors.push({ g: g, t: t, nodes: nodes });
    });

    /* 연결선 먼저 (노드 아래) */
    var lines = [], nodesHtml = [];
    sectors.forEach(function (sec) {
      sec.nodes.forEach(function (o) {
        var t = sec.t;
        var x1 = GC + G_RC * Math.sin(o.a), y1 = GC - G_RC * Math.cos(o.a);
        var x2 = o.x - 14 * Math.sin(o.a), y2 = o.y + 14 * Math.cos(o.a);
        var dash = t.dash ? ' stroke-dasharray="7 6"' : '';
        var w = (sec.g.type === 'family') ? 1.8 : 2.2;
        lines.push('<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="' + t.line + '" stroke-width="' + w + '" opacity=".88" stroke-linecap="round"' + dash + '/>');
      });
    });
    parts.push('<g class="atl-lines">' + lines.join('') + '</g>');

    sectors.forEach(function (sec) {
      sec.nodes.forEach(function (o) {
        var t = sec.t;
        var nameLen = o.np.ko.length;
        nodesHtml.push('<g class="atl-node" data-id="' + esc(o.n.id) + '" tabindex="0" role="button" aria-label="' + esc(o.np.ko) + ' — ' + esc(o.n.label) + ' (누르면 이 인물을 중심으로 다시 그리기)">' +
          '<circle class="atl-nhit" cx="' + o.x.toFixed(1) + '" cy="' + o.y.toFixed(1) + '" r="30" fill="transparent"/>' +
          '<circle class="atl-nd" cx="' + o.x.toFixed(1) + '" cy="' + o.y.toFixed(1) + '" r="15" fill="' + t.color + '" stroke="#fffdf7" stroke-width="2.6"/>' +
          '<text class="atl-nn" x="' + o.x.toFixed(1) + '" y="' + (o.y + 35).toFixed(1) + '" text-anchor="middle" font-size="' + (nameLen >= 6 ? 19.5 : nameLen >= 5 ? 20.5 : nameLen >= 4 ? 23 : 25) + '" font-weight="800" fill="#35312b">' + esc(o.np.ko) + '</text>' +
          '<text class="atl-nr" x="' + o.x.toFixed(1) + '" y="' + (o.y + 54).toFixed(1) + '" text-anchor="middle" font-size="' + (o.n.label.length >= 10 ? 12.6 : o.n.label.length >= 8 ? 13.6 : 15.5) + '" font-weight="600" fill="#7d7464">' + esc(o.n.label) + '</text>' +
          '</g>');
      });
    });
    parts.push('<g class="atl-nodes">' + nodesHtml.join('') + '</g>');
    parts.push('<circle cx="' + GC + '" cy="' + GC + '" r="' + G_OUT + '" fill="none" stroke="#d9cdb2" stroke-width="1.6"/>');
    parts.push(centerSVG(p.ko));
    return parts.join('');
  }

  function centerSVG(ko) {
    var fs = ko.length <= 2 ? 36 : ko.length <= 4 ? 27 : 22;
    return '<g class="atl-center" aria-hidden="true">' +
      '<circle cx="' + GC + '" cy="' + GC + '" r="' + (G_RC + 6) + '" fill="rgba(155,44,44,.10)"/>' +
      '<circle cx="' + GC + '" cy="' + GC + '" r="' + G_RC + '" fill="#a12c2e" stroke="#fffdf7" stroke-width="3.4"/>' +
      '<text x="' + GC + '" y="' + (GC + 1.5) + '" text-anchor="middle" dominant-baseline="central" font-size="' + fs + '" font-weight="800" fill="#fffdf7" letter-spacing="-.3">' + esc(ko) + '</text>' +
      '</g>';
  }

  function renderLegend() {
    var el = byId('atlLegend');
    if (!el) return;
    el.innerHTML = TYPE_ORDER.filter(function (t) { return TYPES[t]; }).map(function (t) {
      var x = TYPES[t];
      return '<span class="atl-lg"><i style="background:' + x.color + '"></i>' + esc(x.ko) + '</span>';
    }).join('');
  }

  function applyGraphXf() {
    var v = byId('atlGraphView');
    if (!v) return;
    /* 화면(viewBox) 좌표 = GC + T + k * (원래 좌표 - GC) */
    v.setAttribute('transform', 'translate(' + (GC + gz.tx).toFixed(2) + ' ' + (GC + gz.ty).toFixed(2) + ') scale(' + gz.k.toFixed(4) + ') translate(' + (-GC) + ' ' + (-GC) + ')');
  }

  function renderGraph(centerId) {
    if (!PEOPLE[centerId]) centerId = 'david';
    state.graphCenter = centerId;
    var svg = byId('atlGraphSvg');
    if (!svg) return;
    var p = PEOPLE[centerId];
    var count = (NB[centerId] || []).length;
    svg.setAttribute('aria-label', p.ko + '을 중심으로 한 원형 인물 관계도, 주변 인물 ' + count + '명');
    svg.innerHTML = '<g id="atlGraphView">' + buildGraphSVG(centerId) + '</g>';
    gz.k = 1; gz.tx = 0; gz.ty = 0;
    applyGraphXf();
    renderGraphInfo(centerId);
  }

  function renderGraphInfo(id) {
    var p = PEOPLE[id];
    var info = byId('atlInfo');
    if (!info || !p) return;
    var count = (NB[id] || []).length;
    var html = '<div class="atl-info-head">' +
      '<div class="atl-info-t"><h3 id="atlInfoName">' + esc(p.ko) + '</h3><span class="atl-info-role">' + esc(p.role || '') + '</span></div>' +
      '<span class="atl-info-count">관계 ' + count + '명</span></div>' +
      '<p class="atl-info-intro">' + esc(p.intro || '') + '</p>' +
      '<div class="atl-info-acts">' +
      (J_BY[id] ? '<button type="button" class="atl-btn primary" id="atlInfoJourney">🧭 여정 지도 보기</button>' : '') +
      (state.graphHist.length ? '<button type="button" class="atl-btn" id="atlInfoBack">↩ 이전 인물 · ' + esc(PEOPLE[state.graphHist[state.graphHist.length - 1]].ko) + '</button>' : '') +
      '</div>';
    info.innerHTML = html;
  }

  function recenter(id, pushHist) {
    if (!PEOPLE[id] || id === state.graphCenter) return;
    if (pushHist !== false) state.graphHist.push(state.graphCenter);
    renderGraph(id);
    if (state.big.graph) { /* big view 유지 */ }
  }

  function graphBack() {
    if (!state.graphHist.length) return;
    var prev = state.graphHist.pop();
    renderGraph(prev);
  }

  function zoomAt(vbP, newK) {
    newK = clamp(newK, 0.55, 3.4);
    var f = newK / gz.k;
    gz.tx = (vbP.x - GC) - f * ((vbP.x - GC) - gz.tx);
    gz.ty = (vbP.y - GC) - f * ((vbP.y - GC) - gz.ty);
    gz.k = newK;
    applyGraphXf();
  }

  function zoomBy(f) { zoomAt({ x: GC, y: GC }, gz.k * f); }
  function zoomReset() { gz.k = 1; gz.tx = 0; gz.ty = 0; applyGraphXf(); }

  /* ----- 포인터(드래그·핀치) ----- */
  var ptrs = {};
  var gest = null;
  var movedFlag = false;
  var pointersBound = false;

  function toVB(svg, clientX, clientY) {
    var ctm = svg.getScreenCTM();
    if (!ctm) return { x: GC, y: GC };
    var pt = svg.createSVGPoint();
    pt.x = clientX; pt.y = clientY;
    var p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }
  function ptrList() { return Object.keys(ptrs).map(function (k) { return ptrs[k]; }); }
  function beginGesture() {
    var arr = ptrList();
    if (!arr.length) { gest = null; return; }
    var svg = byId('atlGraphSvg');
    if (!svg) return;
    if (arr.length === 1) {
      var p = toVB(svg, arr[0].x, arr[0].y);
      gest = { mode: 'pan', k0: gz.k, tx0: gz.tx, ty0: gz.ty, p0: p,
        q: { x: GC + (p.x - GC - gz.tx) / gz.k, y: GC + (p.y - GC - gz.ty) / gz.k } };
    } else {
      var a = arr[0], b = arr[1];
      var mid = toVB(svg, (a.x + b.x) / 2, (a.y + b.y) / 2);
      gest = { mode: 'pinch', k0: gz.k, tx0: gz.tx, ty0: gz.ty,
        dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), mid: mid,
        q: { x: GC + (mid.x - GC - gz.tx) / gz.k, y: GC + (mid.y - GC - gz.ty) / gz.k } };
    }
  }
  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (Object.keys(ptrs).length === 1) movedFlag = false;
    beginGesture();
  }
  function onPointerMove(e) {
    if (!ptrs[e.pointerId] || !gest) return;
    ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
    var svg = byId('atlGraphSvg');
    var arr = ptrList();
    if (gest.mode === 'pan' && arr.length === 1) {
      var p = toVB(svg, arr[0].x, arr[0].y);
      var dx = p.x - gest.p0.x, dy = p.y - gest.p0.y;
      if (Math.abs(dx) + Math.abs(dy) > 2.2) movedFlag = true;
      gz.tx = gest.tx0 + dx; gz.ty = gest.ty0 + dy;
      applyGraphXf();
    } else if (arr.length >= 2) {
      if (gest.mode !== 'pinch') { beginGesture(); return; }
      var a = arr[0], b = arr[1];
      var dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      var mid = toVB(svg, (a.x + b.x) / 2, (a.y + b.y) / 2);
      var k = clamp(gest.k0 * dist / gest.dist, 0.55, 3.4);
      gz.k = k;
      gz.tx = mid.x - GC - k * (gest.q.x - GC);
      gz.ty = mid.y - GC - k * (gest.q.y - GC);
      if (Math.abs(k - gest.k0) > 0.03) movedFlag = true;
      applyGraphXf();
    }
  }
  function onPointerUp(e) {
    if (!ptrs[e.pointerId]) return;
    delete ptrs[e.pointerId];
    if (Object.keys(ptrs).length) beginGesture(); else gest = null;
  }

  function bindGraphPointers() {
    if (pointersBound) return;
    pointersBound = true;
    var wrap = byId('atlGraphWrap');
    wrap.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    wrap.addEventListener('wheel', function (e) {
      if (!state.open || state.tab !== 'graph') return;
      e.preventDefault();
      var svg = byId('atlGraphSvg');
      var p = toVB(svg, e.clientX, e.clientY);
      zoomAt(p, gz.k * Math.exp(-e.deltaY * 0.0016));
    }, { passive: false });
    wrap.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    wrap.addEventListener('touchmove', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  }

  /* ============================================================
     5. 크게 보기
     ============================================================ */
  function exitBig(kind, silent) {
    if (!state.big[kind]) return;
    var card = byId(kind === 'map' ? 'atlMapCard' : 'atlGCard');
    var btn = byId(kind === 'map' ? 'atlMapBig' : 'atlGraphBig');
    state.big[kind] = false;
    card.classList.remove('big');
    if (btn) { btn.innerHTML = '⛶ 크게 보기'; btn.setAttribute('aria-pressed', 'false'); }
    if (!state.big.map && !state.big.graph) document.body.classList.remove('atl-big-open');
    if (silent) return;
    if (kind === 'map' && M.map) { setTimeout(function () { M.map.invalidateSize(); fitMapBounds(9.2); layoutMarkers(); }, 60); }
  }

  function toggleBig(kind) {
    var on = !state.big[kind];
    var card = byId(kind === 'map' ? 'atlMapCard' : 'atlGCard');
    var btn = byId(kind === 'map' ? 'atlMapBig' : 'atlGraphBig');
    state.big[kind] = on;
    card.classList.toggle('big', on);
    if (on) document.body.classList.add('atl-big-open');
    else if (!state.big.map && !state.big.graph) document.body.classList.remove('atl-big-open');
    btn.innerHTML = on ? '✕ 원래 크기로' : '⛶ 크게 보기';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (kind === 'map') {
      setTimeout(function () {
        if (M.map) { M.map.invalidateSize(); fitMapBounds(on ? 10.2 : 9.2); layoutMarkers(); }
      }, 80);
    } else {
      setTimeout(function () { zoomReset(); }, 30);
    }
  }

  /* ============================================================
     6. 초기화 · 이벤트 연결
     ============================================================ */
  function init() {
    if (state.ready) return;
    var view = byId('atlasView');
    if (!view) return;
    state.ready = true;

    bindGraphPointers();
    renderLegend();

    var btnAtlas = byId('btnAtlas');
    if (btnAtlas) btnAtlas.addEventListener('click', function () {
      if (state.open) close(); else open();
    });
    byId('atlClose').addEventListener('click', function () { close(); });

    /* 탭 */
    Array.prototype.forEach.call(document.querySelectorAll('.atl-tabs [data-atab]'), function (b) {
      b.addEventListener('click', function () { showTab(b.dataset.atab); window.scrollTo(0, 0); });
    });

    /* 검색 */
    var inp = byId('atlSearch');
    inp.addEventListener('input', function () { renderSuggest(inp.value); });
    inp.addEventListener('focus', function () { if (inp.value.trim()) renderSuggest(inp.value); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var first = $('#atlSuggest .atl-sr');
        if (first) chooseEntity(first.dataset.id);
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        hideSuggest();
      }
    });
    byId('atlSearchClear').addEventListener('click', function () {
      inp.value = ''; hideSuggest(); inp.focus();
    });
    byId('atlSuggest').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.atl-sr') : null;
      if (b) chooseEntity(b.dataset.id);
    });
    document.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('.atl-searchwrap')) hideSuggest();
    });

    /* 인물 지도 */
    byId('atlPeople').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.atl-chip') : null;
      if (!b) return;
      state.mapJourney = b.dataset.jid;
      renderPeopleChips();
      drawCurrentJourney();
    });
    byId('atlStops').addEventListener('click', function (e) {
      var go = e.target.closest ? e.target.closest('.atl-go') : null;
      if (go) { openChapter(+go.dataset.book, +go.dataset.ch, +go.dataset.v); return; }
      var main = e.target.closest ? e.target.closest('.atl-stop-main') : null;
      if (!main) return;
      focusStopNumber(+main.dataset.n);
    });
    byId('atlMapBig').addEventListener('click', function () { toggleBig('map'); });

    /* 관계도 */
    var svg = byId('atlGraphSvg');
    svg.addEventListener('click', function (e) {
      if (movedFlag) { movedFlag = false; return; }
      var g = e.target.closest ? e.target.closest('.atl-node') : null;
      if (g && g.dataset.id) recenter(g.dataset.id, true);
    });
    svg.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var g = e.target.closest ? e.target.closest('.atl-node') : null;
      if (g && g.dataset.id) { e.preventDefault(); recenter(g.dataset.id, true); }
    });
    byId('atlZoomIn').addEventListener('click', function () { zoomBy(1.28); });
    byId('atlZoomOut').addEventListener('click', function () { zoomBy(1 / 1.28); });
    byId('atlZoomReset').addEventListener('click', function () { zoomReset(); });
    byId('atlGraphBig').addEventListener('click', function () { toggleBig('graph'); });
    byId('atlInfo').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b) return;
      if (b.id === 'atlInfoJourney') {
        state.mapJourney = state.graphCenter;
        showTab('map');
        window.scrollTo(0, 0);
      } else if (b.id === 'atlInfoBack') {
        graphBack();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !state.open) return;
      if (state.big.map || state.big.graph) { exitBig('map'); exitBig('graph'); return; }
      if (!$('#atlSuggest').hidden) { hideSuggest(); return; }
      close();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.DBAtlas = {
    open: open,
    close: close,
    isOpen: isOpen,
    closeFromChapter: function () { if (state.open) close(true); },
    choose: chooseEntity,
    state: state
  };
})();
