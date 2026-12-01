/* Villa Amano TV · schermmotor voor Google TV, Android, iPhone/iPad en browser.
   Gewone JavaScript, geen framework, geen build. Bediening: pijlen, OK en Back; aanraken en muis werken ook. */
(function () {
  'use strict';
  var K = 'va_tv_s', KS = 'va_tv_state', KL = 'va_tv_lang', KR = 'va_tv_apps_t';
  var VERSION_WEB = '1.0.0';
  var $ = function (i) { return document.getElementById(i); };
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }, del: function (k) { try { localStorage.removeItem(k); } catch (e) {} } };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /* ---------- toestel ---------- */
  var bridge = window.AmanoTV || null;
  var qs = new URLSearchParams(location.search);
  var PLATS = ['android-tv', 'android-mobile', 'appletv', 'ios', 'web'];
  var plat = '';
  try { plat = bridge && bridge.platform ? String(bridge.platform()) : ''; } catch (e) {}
  if (PLATS.indexOf(plat) < 0) plat = qs.get('platform') || '';
  if (PLATS.indexOf(plat) < 0) plat = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'ios' : 'web';
  var appVersion = VERSION_WEB;
  try { if (bridge && bridge.version) appVersion = String(bridge.version()); } catch (e) {}
  var touch = !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
  if (plat === 'android-tv') document.body.classList.add('tv');

  /* ---------- toestand ---------- */
  var sec = ls.get(K), S = null, V = 'home', B = null, timer = null, fastUntil = 0, lastFull = 0, online = true;
  var homeFocus = null, lastMsg = 0, resetSeen = 0, ovBack = null, lastKey = Date.now(), idle = false, wx = null, sig = '';
  try { S = JSON.parse(ls.get(KS) || 'null'); } catch (e) { S = null; }

  /* ---------- taal ---------- */
  function lang() {
    var o = null; try { o = JSON.parse(ls.get(KL) || 'null'); } catch (e) {}
    var key = S && S.stay ? S.stay.key : '';
    if (o && o.key === key && window.I18N[o.lang]) return o.lang;
    return S && window.I18N[S.lang] ? S.lang : 'nl';
  }
  function t(k, v) { var s = (window.I18N[lang()] || {})[k]; if (s == null) s = window.I18N.nl[k]; if (v) Object.keys(v).forEach(function (x) { s = String(s).replace('{' + x + '}', v[x]); }); return s; }
  function food(nl, own) { var L = lang(); if (own) return own; if (L === 'nl') return nl; var f = window.I18N_FOOD[nl]; return f ? f[['fr', 'en', 'de'].indexOf(L)] : nl; }
  function mName(m) { return food(m.name, lang() !== 'nl' ? m['name_' + lang()] : ''); }
  function mTag(m) { return food(m.tag, lang() !== 'nl' ? m['tag_' + lang()] : ''); }
  function mItems(m) { var L = lang(), own = L !== 'nl' ? m['items_' + L] : null; return own && own.length ? own : (m.items || []).map(function (x) { return food(x); }); }

  /* ---------- tijd in Bilzen ---------- */
  function be() {
    var p = {}; new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return { date: p.year + '-' + p.month + '-' + p.day, time: p.hour + ':' + p.minute, mins: +p.hour * 60 + +p.minute };
  }
  function addDays(d, n) { var x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function niceDate(d, long) { return new Date(d + 'T12:00:00Z').toLocaleDateString(t('locale'), long ? { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' } : { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  function dayWord(d) { var n = be(); return d === n.date ? t('todayW') : d === addDays(n.date, 1) ? t('tomorrowW') : niceDate(d); }
  function hm(m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }
  function eur(n) { return '€' + Number(n).toLocaleString('nl-BE', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }

  /* ---------- QR ---------- */
  function qr(text) {
    try {
      var q = window.qrcode(0, 'M'); q.addData(String(text)); q.make();
      var n = q.getModuleCount(), d = '';
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z';
      return '<svg class="qr" viewBox="-2 -2 ' + (n + 4) + ' ' + (n + 4) + '" shape-rendering="crispEdges" role="img" aria-label="QR"><rect x="-2" y="-2" width="' + (n + 4) + '" height="' + (n + 4) + '" fill="#fff"/><path d="' + d + '" fill="#100d0b"/></svg>';
    } catch (e) { return ''; }
  }
  function wifiQr(name, pass) { var x = function (s) { return String(s).replace(/([\\;,:"])/g, '\\$1'); }; return 'WIFI:T:WPA;S:' + x(name) + ';P:' + x(pass) + ';;'; }

  /* ---------- netwerk ---------- */
  function hdr(extra) { var h = { 'x-tv': sec || '', 'x-tv-platform': plat, 'x-tv-version': appVersion }; if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; }); return h; }
  function post(a, body) { return fetch('/api/ops?a=' + a, { method: 'POST', headers: hdr({ 'content-type': 'application/json' }), body: JSON.stringify(body || {}) }).then(function (r) { return r.json().then(function (j) { j._code = r.status; return j; }); }); }
  function setOnline(v) { online = v; var o = $('off'); o.textContent = t('offline'); o.className = v ? '' : 'on'; }
  function pairStart() {
    fetch('/api/ops?a=tv-pair-start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(function (r) { return r.json(); }).then(function (j) {
      setOnline(true);
      if (j.secret) { sec = j.secret; ls.set(K, sec); showPair(j.code); }
      schedule(j.secret ? 5000 : 20000);
    }).catch(function () { setOnline(false); schedule(30000); });
  }
  function showPair(code) { if (code) $('code').textContent = code; $('pair').className = 'layer on'; pauseVideo(); }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(poll, ms); }
  function poll(full) {
    clearTimeout(timer);
    if (!sec) { pairStart(); return; }
    var light = full !== true && S && S.v != null && Date.now() - lastFull < 600000 && S.date === be().date;
    fetch('/api/ops?a=tv-state' + (light ? '&v=' + S.v : ''), { headers: hdr(), cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      setOnline(true);
      if (j.paired) {
        $('pair').className = 'layer';
        if (j.same) { if (!!j.reset !== !!S.reset) { poll(true); return; } }
        else { lastFull = Date.now(); apply(j); }
        schedule(Date.now() < fastUntil ? 5000 : 15000);
      } else if (j.code) { showPair(j.code); schedule(5000); }
      else { sec = null; ls.del(K); ls.del(KS); S = null; sig = ''; pairStart(); }
    }).catch(function () { setOnline(false); schedule(30000); });
  }
  function apply(j) {
    var first = !S || !S.paired;
    S = j; ls.set(KS, JSON.stringify(j));
    document.documentElement.lang = lang();
    if (j.msg && j.msg.t !== lastMsg) { lastMsg = j.msg.t; toast(j.msg.text, 60000); }
    handleReset();
    reportApps();
    if (V === 'bf' && B && B.step === 'status' && !j.order) { B = null; V = 'home'; }
    if (V === 'bf' && !j.stay) { B = null; V = 'home'; }
    render(first);
  }

  /* ---------- achtergrond ---------- */
  var ROOM_VID = { 'rose-1': 'room-rose', 'clear-1': 'room-clear', 'sun-1': 'room-sun', 'moon-1': 'room-moon', 'ame-1': 'room-amethyst' };
  var bgCur = '', front = 1;
  function setBg() {
    if (!S || !S.screen) return;
    var bg = S.screen.bg || 'villa-avond', useVideo = !!(S.info && S.info.video) && !/^https:/.test(bg);
    var vid = useVideo ? (ROOM_VID[bg] ? '/vid/' + ROOM_VID[bg] + '.mp4' : '/vid/hero-1080.mp4') : '';
    var img = vid ? (ROOM_VID[bg] ? '/vid/' + ROOM_VID[bg] + '-poster.jpg' : '/vid/poster.jpg') : (/^https:/.test(bg) ? bg : '/img/' + bg + '.jpg');
    var key = vid + '|' + img;
    if (key !== bgCur) {
      bgCur = key;
      var pre = new Image();
      pre.onload = pre.onerror = function () { var a = $('b' + front), n = $('b' + (front === 1 ? 2 : 1)); n.style.backgroundImage = 'url("' + img + '")'; n.className = 'layer bgi on'; a.className = 'layer bgi'; front = front === 1 ? 2 : 1; };
      pre.src = img;
      var v = $('bgv'); v.className = 'layer';
      if (vid) { v.src = vid; v.oncanplay = function () { v.className = 'layer on'; }; } else { v.removeAttribute('src'); try { v.load(); } catch (e) {} }
    }
    if (V === 'home' && !idle && $('pair').className.indexOf('on') < 0) playVideo(); else pauseVideo();
  }
  function playVideo() { var v = $('bgv'); if (v.getAttribute('src')) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } }
  function pauseVideo() { try { $('bgv').pause(); } catch (e) {} }

  /* ---------- weer (Open-Meteo, Bilzen) ---------- */
  function wxGroup(c) { return c === 0 ? 0 : c <= 2 ? 1 : c === 3 ? 2 : c <= 48 ? 3 : c <= 67 ? 4 : c <= 77 ? 5 : c <= 82 ? 6 : c <= 86 ? 5 : 7; }
  function loadWx() {
    fetch('https://api.open-meteo.com/v1/forecast?latitude=50.873&longitude=5.518&current=temperature_2m,weather_code&timezone=Europe%2FBrussels').then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.current) { wx = { temp: Math.round(j.current.temperature_2m), code: j.current.weather_code }; tick(); }
    }).catch(function () {});
  }
  function tick() {
    var ck = $('ck'); if (!ck) return;
    var d = new Date(), L = t('locale');
    ck.textContent = d.toLocaleTimeString(L, { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Brussels' });
    $('dt').textContent = d.toLocaleDateString(L, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Brussels' });
    $('wx').textContent = wx ? 'Bilzen · ' + wx.temp + '° · ' + t('wx')[wxGroup(wx.code)] : '';
  }

  /* ---------- schermen ---------- */
  function orderLive() {
    var o = S && S.order; if (!o) return null;
    var n = be(), m = +o.time.slice(0, 2) * 60 + +o.time.slice(3);
    if (o.date > n.date) return o;
    if (o.date === n.date && (o.status !== 'geleverd' ? n.mins < m + 120 : n.mins < m + 30)) return o;
    return null;
  }
  function stLabel(s) { return s === 'bereiding' ? t('stPrep') : s === 'geleverd' ? t('stDone') : t('stNew'); }
  function departure() { var n = be(); return !!(S && S.stay && S.stay.to === n.date && n.mins >= 420); }
  function homeLines() {
    var n = be(), out = [], L = lang();
    if (S.stay && S.stay.to === n.date) out.push(t('coToday')); else if (S.stay && S.stay.to === addDays(n.date, 1)) out.push(t('coTomorrow'));
    var base = L === 'nl' && S.screen.lines && S.screen.lines.length ? S.screen.lines : [t('lBf'), t('lPottery'), t('lWell')];
    return out.length ? base.slice(0, 2).concat(out) : base.slice(0, 3);
  }
  function appTile(a, k) {
    var ic = a.icon ? '<img src="' + esc(a.icon) + '" alt="">' : '<span class="mono" style="background:' + esc(a.color || '#3a3029') + '">' + esc((a.name || '?').charAt(0)) + '</span>';
    return '<button class="f app" data-k="' + k + '" data-act="app" data-id="' + esc(a.id) + '">' + ic + '<b>' + esc(a.name) + '</b></button>';
  }
  function vHome() {
    var sc = S.screen, L = lang(), dep = departure(), name = sc.firstName || '';
    var title = dep ? (name ? t('thanks', { n: name }) : t('thanksNoName')) : (L === 'nl' || sc.custom) ? sc.title : (sc.personal ? t('welcomeName', { n: name }) : t('welcome'));
    var o = orderLive();
    var bfSub = !S.stay ? '<small>' + esc(t('bfOff')) + '</small>' : o ? '<small class="st">' + esc(stLabel(o.status) + ' · ' + dayWord(o.date) + ' ' + o.time) + '</small>' : '<small>' + esc(t('tBfSub')) + '</small>';
    var apps = S.apps || [];
    var rev = dep && S.info.review ? '<div class="rev">' + qr(S.info.review) + '<div><h3>' + esc(t('review')) + '</h3><p class="mut">' + esc(t('reviewSub')) + '</p></div></div>' : '';
    return '<div class="home"><div class="top"><img class="logo" src="/img/logo_full.png" alt="Villa Amano"><div class="clock"><b id="ck"></b><span id="dt"></span><span id="wx"></span></div></div>' +
      '<div class="mid"><div class="cap">' + esc(t('room') + ' ' + ('0' + sc.no).slice(-2) + ' · ' + sc.roomName) + '</div><h1>' + esc(title) + '</h1><div class="sub">' + esc(sc.sub || '') + '</div>' +
      '<div class="strip">' + homeLines().map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div></div>' + rev +
      '<div class="rows"><div class="rl cap">' + esc(t('watch')) + '</div><div class="row">' + apps.slice(0, 6).map(function (a) { return appTile(a, 'a-' + a.id); }).join('') +
      '<button class="f app all" data-k="all" data-act="go" data-v="apps"><span class="mono">+</span><b>' + esc(t('allApps')) + '</b></button></div>' +
      '<div class="rl cap">' + esc(t('house')) + '</div><div class="row bigs">' +
      '<button class="f soft big' + (S.stay ? '' : ' dis') + '" data-k="bf" data-act="bf" style="background-image:url(/img/ontbijt-classic.jpg)"><b>' + esc(t('tBf')) + '</b>' + bfSub + '</button>' +
      '<button class="f soft big" data-k="villa" data-act="go" data-v="villa" style="background-image:url(/img/villa-avond.jpg)"><b>' + esc(t('tVilla')) + '</b><small>' + esc(t('tVillaSub')) + '</small></button>' +
      '<button class="f soft big" data-k="today" data-act="go" data-v="today" style="background-image:url(/img/terras.jpg)"><b>' + esc(t('tToday')) + '</b><small>' + esc(t('tTodaySub')) + '</small></button>' +
      '<button class="f soft big" data-k="contact" data-act="go" data-v="contact" style="background-image:url(/img/lounge.jpg)"><b>' + esc(t('tContact')) + '</b><small>' + esc(t('tContactSub')) + '</small></button>' +
      '</div></div>' + (S.reset ? '<button class="f soft chip" data-k="reset" data-act="reset">Personeel · kamer resetten</button>' : '') + '</div>';
  }
  function page(title, body, foot, steps) {
    return '<div class="pg"><div class="ph"><button class="f soft bk" data-k="back" data-act="back">‹ ' + esc(B && B.step > 1 && V === 'bf' ? t('back') : t('home')) + '</button><h2>' + esc(title) + '</h2>' + (steps || '') + '</div><div class="pb">' + body + '</div>' + (foot ? '<div class="pf">' + foot + '</div>' : '') + '</div>';
  }
  function vApps() {
    var apps = S.apps || [];
    return page(t('appsTitle'), apps.length ? '<div class="grid g6">' + apps.map(function (a) { return appTile(a, 'a-' + a.id); }).join('') + '</div>' : '<p class="mut">' + esc(t('noApps')) + '</p>');
  }
  function kv(k, v) { return '<div class="kv"><span>' + esc(k) + '</span><b>' + esc(v) + '</b></div>'; }
  function vVilla() {
    var I = S.info || {}, L = lang();
    var wifi = I.wifiName ? '<div class="qrow">' + (I.wifiPass ? qr(wifiQr(I.wifiName, I.wifiPass)) : '') + '<div style="flex:1">' + kv(t('wifiNet'), I.wifiName) + (I.wifiPass ? kv(t('wifiPass'), I.wifiPass) + '<p class="note">' + esc(t('wifiScan')) + '</p>' : '') + '</div></div>' : '<p class="mut">' + esc(t('wifiAsk')) + '</p>';
    return page(t('villaTitle'), '<div class="cols"><div><div class="card"><h3>' + esc(t('wifi')) + '</h3><div style="height:calc(var(--u)*1.6)"></div>' + wifi + '</div>' +
      '<div class="card" style="margin-top:calc(var(--u)*2.4)"><div class="qrow">' + qr('https://www.villa-amano.be/portaal/#kalender') + '<div><h3>' + esc(t('book')) + '</h3><p class="mut">' + esc(t('bookSub')) + '</p></div></div></div></div>' +
      '<div><div class="card"><h3>' + esc(t('hours')) + '</h3>' + kv(t('checkin'), '15:00–21:00') + kv(t('checkout'), '11:00') + kv(t('late'), t('lateV')) + kv(t('wellness'), '10:00–19:30') + kv(t('pottery'), t('potteryV')) + kv(t('parking'), t('parkingV')) + '</div>' +
      '<div class="sec cap">' + esc(t('lang')) + '</div><div class="grid g4">' + ['nl', 'fr', 'en', 'de'].map(function (x) { return '<button class="f tile' + (x === L ? ' on' : '') + '" data-k="l-' + x + '" data-act="lang" data-l="' + x + '">' + { nl: 'Nederlands', fr: 'Français', en: 'English', de: 'Deutsch' }[x] + '</button>'; }).join('') + '</div>' +
      '<p class="note">' + esc(t('privacy')) + '</p></div></div>');
  }
  function vToday() {
    var ev = S.today || [];
    var tips = [['Alden Biesen', '5 km'], ['Tongeren', '10 km'], ['Hasselt', '15 km'], ['Maastricht', '20 km'], [t('cycle'), t('cycleV')]];
    return page(t('todayTitle'), '<div class="cols"><div class="card"><h3>' + esc(t('agenda')) + '</h3>' + (ev.length ? ev.map(function (e) { return '<div class="ev"><small>' + esc(dayWord(e.date) + (e.time ? ' · ' + e.time : '') + (e.price ? ' · ' + e.price : '')) + '</small><b>' + esc(e.title) + '</b></div>'; }).join('') : '<p class="note">' + esc(t('noEvents')) + '</p>') +
      '<div class="qrow" style="margin-top:calc(var(--u)*2.4)">' + qr('https://www.villa-amano.be/agenda') + '<p class="mut">' + esc(t('bookSub')) + '</p></div></div>' +
      '<div class="card"><h3>' + esc(t('nearby')) + '</h3>' + tips.map(function (x) { return kv(x[0], x[1]); }).join('') + '<div class="qrow" style="margin-top:calc(var(--u)*2.4)">' + qr('https://www.villa-amano.be/omgeving') + '<div><h3>' + esc(t('routes')) + '</h3><p class="mut">' + esc(t('routesSub')) + '</p></div></div></div></div>');
  }
  function vContact() {
    var I = S.info || {}, wa = String(I.whatsapp || '').replace(/\D/g, '');
    return page(t('contactTitle'), '<div class="cols"><div class="card">' + (wa ? '<div class="qrow">' + qr('https://wa.me/' + wa) + '<div><h3>' + esc(t('wa')) + '</h3><p class="mut">' + esc(t('waSub')) + '</p><p style="margin-top:calc(var(--u)*1)">' + esc(I.whatsapp) + '</p></div></div>' : '<div class="qrow">' + qr('mailto:' + (I.email || 'info@villa-amano.com')) + '<div><h3>' + esc(t('mail')) + '</h3><p class="mut">' + esc(t('waSub')) + '</p></div></div>') + '</div>' +
      '<div class="card">' + kv(t('mail'), I.email || 'info@villa-amano.com') + kv(t('sos'), t('sosV')) + '<p class="note">' + esc(t('noDesk')) + '</p></div></div>');
  }

  /* ---------- ontbijt bestellen ---------- */
  function slots(date) { var n = be(), out = []; for (var m = 450; m <= 630; m += 15) if (date !== n.date || m >= n.mins + 45) out.push(m); return out; }
  function bfDates() {
    var st = S.stay, n = be(), out = []; if (!st) return out;
    var tm = addDays(n.date, 1);
    if (n.date > st.from && n.date <= st.to && n.mins < 570 && slots(n.date).length) out.push(n.date);
    if (tm > st.from && tm <= st.to) out.push(tm);
    return out;
  }
  function bfStart(edit) {
    var ds = bfDates(), def = ds.indexOf(addDays(be().date, 1)) > -1 ? addDays(be().date, 1) : ds[0] || '';
    B = { step: 1, qty: {}, extras: {}, date: edit && S.order && ds.indexOf(S.order.date) > -1 ? S.order.date : def, time: 510, where: 'kamer', busy: false, err: '' };
    if (B.date) { var sl = slots(B.date); if (sl.indexOf(B.time) < 0) B.time = sl[0]; }
    V = 'bf';
  }
  function alloc() {
    var left = S.stay && S.stay.breakfast ? S.stay.guests : 0, total = 0, n = 0, rows = [];
    (S.menus || []).forEach(function (m) { var q = B.qty[m.id] || 0; if (!q) return; var f = Math.min(left, q); left -= f; n += q; total += (q - f) * m.price; rows.push({ m: m, q: q, free: f }); });
    var ex = (S.extras || []).filter(function (e) { return B.extras[e.id]; });
    ex.forEach(function (e) { total += e.price; });
    return { rows: rows, extras: ex, total: total, n: n, left: left };
  }
  function stepsBar(n) { return '<div class="steps"><span>' + esc(t('step', { a: n, b: 4 })) + '</span>' + [1, 2, 3, 4].map(function (i) { return '<i class="' + (i <= n ? 'on' : '') + '"></i>'; }).join('') + '</div>'; }
  function vBf() {
    if (B.step === 'status') return vBfStatus();
    var A = alloc();
    if (!bfDates().length) return page(t('tBf'), '<div class="center"><p style="max-width:60vw">' + esc(t('noDates')) + '</p><div style="height:calc(var(--u)*4)"></div><button class="f btn main" data-k="home" data-act="home">' + esc(t('toHome')) + '</button></div>');
    if (B.step === 1) {
      var left = S.stay.breakfast ? S.stay.guests : 0;
      var cards = (S.menus || []).map(function (m) {
        var q = B.qty[m.id] || 0, f = Math.min(left, q); left -= f;
        var pr = q ? (f ? '<span class="grn">' + esc(t('inclN', { n: f })) + '</span>' + (q > f ? ' + ' + eur((q - f) * m.price) : '') : eur(q * m.price)) : (left > 0 ? '<span class="grn">' + esc(t('included')) + '</span>' : eur(m.price) + ' <small class="mut" style="font:300 calc(var(--u)*2.6) var(--sans)">' + esc(t('pp')) + '</small>');
        return '<div class="menu' + (q ? ' sel' : '') + '"><button class="f soft mcard" data-k="m-' + m.id + '" data-act="plus" data-id="' + esc(m.id) + '"><div class="ph2" style="background-image:url(/img/' + esc(m.img) + '.jpg)"></div><div class="mb"><div class="tag">' + esc(mTag(m)) + '</div><h3>' + esc(mName(m)) + '</h3><p>' + mItems(m).map(esc).join(' · ') + '</p><div class="pr">' + pr + '</div></div></button>' +
          '<div class="cnt"><button class="f rb" data-k="mm-' + m.id + '" data-act="minus" data-id="' + esc(m.id) + '" aria-label="−">−</button><b>' + q + '</b><button class="f rb" data-k="mp-' + m.id + '" data-act="plus" data-id="' + esc(m.id) + '" aria-label="+">+</button></div></div>';
      }).join('');
      return page(t('s1'), '<div class="menus">' + cards + '</div>', '<span class="mut">' + esc(S.stay.breakfast ? t('inclInfo', { n: S.stay.guests }) : t('s1Hint')) + '</span><button class="f btn main' + (A.n ? '' : ' dis') + '" data-k="next" data-act="next">' + esc(t('next')) + ' ›</button>', stepsBar(1));
    }
    if (B.step === 2) {
      return page(t('s2'), '<p class="mut" style="margin-bottom:calc(var(--u)*3)">' + esc(t('s2Hint')) + '</p><div class="grid g4">' + (S.extras || []).map(function (e) { var on = !!B.extras[e.id]; return '<button class="f tile xt' + (on ? ' on' : '') + '" data-k="e-' + e.id + '" data-act="extra" data-id="' + esc(e.id) + '"><b>' + esc(food(e.name, lang() !== 'nl' ? e['name_' + lang()] : '')) + '</b>' + eur(e.price) + '<small>' + esc(on ? '✓ ' + t('added') : t('add')) + '</small></button>'; }).join('') + '</div>',
        '<button class="f btn main" data-k="next" data-act="next">' + esc(t('next')) + ' ›</button>', stepsBar(2));
    }
    if (B.step === 3) {
      var ds = bfDates(), sl = slots(B.date);
      return page(t('s3'), (ds.length > 1 ? '<div class="sec cap">' + esc(t('day')) + '</div><div class="grid g4">' + ds.map(function (d) { return '<button class="f tile' + (d === B.date ? ' on' : '') + '" data-k="d-' + d + '" data-act="date" data-d="' + d + '">' + esc(dayWord(d)) + '<small>' + esc(niceDate(d)) + '</small></button>'; }).join('') + '</div>' : '<div class="sec cap">' + esc(dayWord(B.date) + ' · ' + niceDate(B.date, 1)) + '</div>') +
        '<div class="sec cap">' + esc(t('time')) + '</div><div class="grid g7">' + sl.map(function (m) { return '<button class="f tile' + (m === B.time ? ' on' : '') + '" data-k="t-' + m + '" data-act="time" data-m="' + m + '">' + hm(m) + '</button>'; }).join('') + '</div>' +
        '<div class="sec cap">' + esc(t('place')) + '</div><div class="grid g4">' + [['kamer', t('inRoom')], ['terras', t('onTerrace')]].map(function (x) { return '<button class="f tile' + (x[0] === B.where ? ' on' : '') + '" data-k="w-' + x[0] + '" data-act="where" data-w="' + x[0] + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>',
        '<button class="f btn main" data-k="next" data-act="next">' + esc(t('next')) + ' ›</button>', stepsBar(3));
    }
    return page(t('s4'), '<div class="card sum">' + A.rows.map(function (r) { return kv(r.q + '× ' + mName(r.m), r.free === r.q ? t('included') : (r.free ? t('inclN', { n: r.free }) + ' + ' : '') + eur((r.q - r.free) * r.m.price)); }).join('') +
      A.extras.map(function (e) { return kv('+ ' + food(e.name, lang() !== 'nl' ? e['name_' + lang()] : ''), eur(e.price)); }).join('') +
      kv(t('s3'), dayWord(B.date) + ' ' + hm(B.time) + ' · ' + (B.where === 'terras' ? t('onTerrace') : t('inRoom'))) +
      '<div class="tot"><span>' + esc(t('total')) + '</span><b>' + esc(A.total ? eur(A.total) : t('free')) + '</b></div><p class="note">' + esc(A.total ? t('billNote') : t('inclNote')) + '</p></div><div class="err">' + esc(B.err || '') + '</div>' +
      '<div style="text-align:center"><button class="f btn main xl' + (B.busy ? ' dis' : '') + '" data-k="order" data-act="order">' + esc(B.busy ? t('sending') : t('order')) + '</button></div>', '', stepsBar(4));
  }
  function vBfStatus() {
    var o = S.order; if (!o) return page(t('tBf'), '');
    var i = o.status === 'geleverd' ? 2 : o.status === 'bereiding' ? 1 : 0, can = o.status === 'nieuw' && bfDates().length;
    return page(t('tBf'), '<div class="center"><h2>' + esc(B.fresh ? t('done') : t('orderFor', { d: dayWord(o.date).toLowerCase(), t: o.time })) + '</h2>' +
      (B.fresh ? '<p class="mut" style="margin-top:calc(var(--u)*1.6)">' + esc(t('orderFor', { d: dayWord(o.date).toLowerCase(), t: o.time })) + '</p>' : '') +
      '<div class="track">' + [t('stNew'), t('stPrep'), t('stDone')].map(function (x, k) { return '<div class="' + (k <= i ? 'on' : '') + (k === i ? ' cur' : '') + '">' + (k <= i ? '✓ ' : '') + esc(x) + '</div>'; }).join('') + '</div>' +
      '<p>' + o.items.map(function (x) { var m = (S.menus || []).filter(function (y) { return y.id === x.id; })[0]; return x.qty + '× ' + esc(m ? mName(m) : x.name); }).join(' · ') + (o.extras.length ? ' · ' + o.extras.map(function (x) { return esc(food(x)); }).join(' · ') : '') + '</p>' +
      '<p class="mut" style="margin-top:calc(var(--u)*1)">' + esc((o.where === 'terras' ? t('onTerrace') : t('inRoom')) + ' · ' + (o.total ? eur(o.total) : t('free'))) + '</p>' +
      '<div style="display:flex;gap:2vw;margin-top:calc(var(--u)*5)"><button class="f btn main" data-k="home" data-act="home">' + esc(t('toHome')) + '</button>' + (can ? '<button class="f btn" data-k="chg" data-act="bfedit">' + esc(t('change')) + '</button>' : '') + '</div></div>');
  }
  function sendOrder() {
    if (B.busy) return; var A = alloc();
    B.busy = true; B.err = ''; render();
    post('tv-order', { date: B.date, time: hm(B.time), where: B.where, items: A.rows.map(function (r) { return { id: r.m.id, qty: r.q }; }), extras: A.extras.map(function (e) { return e.id; }) }).then(function (j) {
      if (j.ok) { fastUntil = Date.now() + 120000; B = { step: 'status', fresh: true }; S.order = S.order || null; poll(true); render(); }
      else { B.busy = false; B.err = lang() === 'nl' && j.error ? j.error : t('err'); render(); }
    }).catch(function () { B.busy = false; B.err = t('err'); render(); });
  }

  /* ---------- apps openen ---------- */
  function openApp(id) {
    var a = (S.apps || []).filter(function (x) { return x.id === id; })[0]; if (!a) return;
    if (bridge && bridge.launchApp) { try { bridge.launchApp(a.pkg || '', a.web || ''); } catch (e) { toast(t('err')); } return; }
    if (plat === 'appletv') { overlay('<div class="card">' + (a.icon ? '<img class="ic" src="' + esc(a.icon) + '" alt="">' : '') + '<h2>' + esc(t('appleCard', { n: a.name })) + '</h2><button class="f btn main" data-k="ok" data-act="close">' + esc(t('ok')) + '</button></div>'); return; }
    if (a.web && (plat === 'ios' || plat === 'android-mobile' || touch)) { location.href = a.web; return; }
    toast(t('appNote'));
  }
  function reportApps() {
    if (!bridge || !bridge.installedApps || !sec) return;
    var last = +ls.get(KR) || 0; if (Date.now() - last < 864e5) return;
    ls.set(KR, String(Date.now()));
    setTimeout(function () { try { var list = JSON.parse(bridge.installedApps() || '[]'); post('tv-apps-report', { apps: list }).catch(function () { ls.del(KR); }); } catch (e) {} }, 3000);
  }

  /* ---------- kamer resetten (app-logins wissen) ---------- */
  var resetBusy = false;
  function handleReset() {
    if (!S.reset || resetBusy) return;
    var owner = false; try { owner = !!(bridge && bridge.isDeviceOwner && bridge.isDeviceOwner()); } catch (e) {}
    if (owner) {
      resetBusy = true;
      setTimeout(function () {
        var out = { cleared: [] };
        try { out = JSON.parse(bridge.resetApps(JSON.stringify((S.resetApps || []).map(function (x) { return x.pkg; }).filter(Boolean))) || '{}'); } catch (e) {}
        post('tv-reset-done', { cleared: out.cleared || [], mode: 'owner' }).then(function () { resetBusy = false; S.reset = false; poll(true); }).catch(function () { resetBusy = false; });
      }, 500);
    } else if (!S.stay && resetSeen !== 1 && !$('ov').classList.contains('on')) { resetSeen = 1; resetPin(); }
  }
  var pin = '';
  function resetPin(msg) {
    overlay('<div class="card"><h2>Kamer resetten</h2><p class="mut">Alleen voor personeel. Geef de pincode van 4 cijfers.</p><div class="dots">' + '•'.repeat(pin.length) + '</div><div class="err">' + esc(msg || '') + '</div><div class="pad">' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button class="f tile" data-k="p' + n + '" data-act="pin" data-n="' + n + '">' + n + '</button>'; }).join('') +
      '<button class="f tile" data-k="pc" data-act="close">✕</button><button class="f tile" data-k="p0" data-act="pin" data-n="0">0</button><button class="f tile" data-k="pb" data-act="pin" data-n="b">⌫</button></div></div>', 'p5');
  }
  function resetGuide() {
    var apps = S.resetApps || [], canOpen = !!(bridge && bridge.openAppSettings);
    overlay('<div class="card" style="min-width:56vw"><h2>Logins wissen</h2><p class="mut">' + (canOpen ? 'Open elke app, kies <b style="color:var(--text)">Gegevens wissen</b> en kom terug met Back.' : 'Meld af in elke app op dit toestel en tik daarna op Klaar.') + '</p><div>' +
      apps.map(function (a, i) { return '<div class="rl2"><span>' + esc(a.name) + '</span>' + (canOpen && a.pkg ? '<button class="f btn" data-k="rs' + i + '" data-act="appset" data-p="' + esc(a.pkg) + '">Open instellingen</button>' : '') + '</div>'; }).join('') +
      '</div><button class="f btn main" data-k="rdone" data-act="resetdone">Klaar · alles gewist</button></div>', canOpen && apps.length ? 'rs0' : 'rdone');
  }

  /* ---------- overlay, toast ---------- */
  function overlay(html, focusKey) { var o = $('ov'); if (!o.classList.contains('on')) ovBack = document.activeElement; o.innerHTML = html; o.className = 'layer on'; var el = (focusKey && o.querySelector('[data-k="' + focusKey + '"]')) || o.querySelector('.f'); if (el) el.focus(); }
  function closeOv() { var o = $('ov'); o.className = 'layer'; o.innerHTML = ''; pin = ''; if (ovBack && document.contains(ovBack)) ovBack.focus(); else focusDefault(); }
  var toastT = null;
  function toast(m, ms) { var e = $('toast'); e.textContent = m; e.className = 'on'; clearTimeout(toastT); toastT = setTimeout(function () { e.className = ''; }, ms || 3500); }

  /* ---------- tekenen en focus ---------- */
  function scope() { return $('ov').classList.contains('on') ? $('ov') : $('view'); }
  function focusables() { return Array.prototype.filter.call(scope().querySelectorAll('.f'), function (e) { return e.offsetParent !== null || e.getClientRects().length; }); }
  function startKey() {
    var n = be(), eve = S && S.stay && n.mins >= 1020 && S.stay.to === addDays(n.date, 1);
    if (S && S.stay && ((n.mins >= 360 && n.mins < 630) || eve)) return 'bf';
    return S && S.apps && S.apps.length ? 'a-' + S.apps[0].id : 'bf';
  }
  function defaultKey() {
    if (V === 'home') return homeFocus || startKey();
    if (V === 'bf' && B) { if (B.step === 1) return (S.menus || [])[0] ? 'm-' + S.menus[0].id : 'next'; if (B.step === 2) return (S.extras || [])[0] ? 'e-' + S.extras[0].id : 'next'; if (B.step === 3) return 't-' + B.time; if (B.step === 4) return 'order'; return 'home'; }
    if (V === 'apps') return S.apps && S.apps[0] ? 'a-' + S.apps[0].id : 'back';
    if (V === 'villa') return 'l-' + lang();
    return 'back';
  }
  function focusKey(k) { var el = k && $('view').querySelector('[data-k="' + k + '"]'); if (el) { el.focus({ preventScroll: false }); return true; } return false; }
  function focusDefault() { if (focusKey(defaultKey())) return; var l = focusables(); if (l[0]) l[0].focus(); }
  function render(fresh) {
    if (!S || !S.paired) return;
    var html = V === 'home' ? vHome() : V === 'bf' ? vBf() : V === 'apps' ? vApps() : V === 'villa' ? vVilla() : V === 'today' ? vToday() : vContact();
    var s = V + '|' + lang() + '|' + html;
    if (s !== sig) {
      var act = document.activeElement, keep = act && $('view').contains(act) ? act.getAttribute('data-k') : null, pb = $('view').querySelector('.pb'), sc = pb ? pb.scrollTop : 0, sameView = sig.split('|')[0] === V;
      sig = s; $('view').innerHTML = html; document.body.classList.toggle('page', V !== 'home');
      var pb2 = $('view').querySelector('.pb'); if (pb2 && sameView) pb2.scrollTop = sc;
      if (!$('ov').classList.contains('on')) { if (fresh || !sameView || !keep || !focusKey(keep)) focusDefault(); }
      tick();
    }
    setBg();
  }
  function go(v, key) { V = v; if (v !== 'bf') B = null; render(true); if (key) focusKey(key); if (v !== 'home') { var pb = $('view').querySelector('.pb'); if (pb) pb.scrollTop = 0; } }
  function goHome(fresh) { if (fresh) homeFocus = null; B = null; go('home'); }
  function back() {
    if ($('ov').classList.contains('on')) { closeOv(); return true; }
    if (V === 'home') return true; // op Home doet Back niets: gasten verlaten de app niet per ongeluk
    if (V === 'bf' && B && B.step > 1 && B.step <= 4) { B.step--; B.err = ''; render(true); return true; }
    goHome(); return true;
  }
  window.amanoBack = back;

  var ACT = {
    go: function (d, el) { homeFocus = el.getAttribute('data-k'); go(d.v); },
    home: function () { goHome(); }, back: function () { back(); }, close: function () { closeOv(); },
    app: function (d, el) { if (V === 'home') homeFocus = el.getAttribute('data-k'); openApp(d.id); },
    bf: function () { homeFocus = 'bf'; if (!S.stay) { toast(t('bfOff')); return; } if (orderLive()) { B = { step: 'status' }; V = 'bf'; render(true); } else { bfStart(); render(true); } },
    bfedit: function () { bfStart(true); render(true); },
    plus: function (d) { B.qty[d.id] = Math.min(6, (B.qty[d.id] || 0) + 1); render(); },
    minus: function (d) { B.qty[d.id] = Math.max(0, (B.qty[d.id] || 0) - 1); render(); },
    extra: function (d) { B.extras[d.id] = !B.extras[d.id]; render(); },
    date: function (d) { B.date = d.d; var sl = slots(B.date); if (sl.indexOf(B.time) < 0) B.time = sl[0]; render(); },
    time: function (d) { B.time = +d.m; render(); }, where: function (d) { B.where = d.w; render(); },
    next: function () { if (B.step === 1 && !alloc().n) { toast(t('chooseOne')); return; } B.step++; render(true); },
    order: function () { sendOrder(); },
    lang: function (d) { ls.set(KL, JSON.stringify({ lang: d.l, key: S.stay ? S.stay.key : '' })); document.documentElement.lang = d.l; setOnline(online); render(); focusKey('l-' + d.l); },
    reset: function () { pin = ''; resetPin(); },
    pin: function (d) {
      if (d.n === 'b') pin = pin.slice(0, -1); else if (pin.length < 4) pin += d.n;
      if (pin.length < 4) { resetPin(); focusScope('p' + (d.n === 'b' ? 'b' : d.n)); return; }
      var p = pin; pin = '';
      post('tv-pin', { pin: p }).then(function (j) { if (j.ok) resetGuide(); else resetPin(j.error || 'Pincode klopt niet'); }).catch(function () { resetPin('Geen verbinding'); });
    },
    appset: function (d) { try { bridge.openAppSettings(d.p); } catch (e) {} },
    resetdone: function () { post('tv-reset-done', { cleared: (S.resetApps || []).map(function (x) { return x.pkg; }), mode: 'guided' }).then(function () { S.reset = false; closeOv(); sig = ''; render(); toast('Kamer gereset ✓'); poll(true); }).catch(function () { toast('Geen verbinding'); }); },
  };
  function focusScope(k) { var el = $('ov').querySelector('[data-k="' + k + '"]'); if (el) el.focus(); }
  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-act]') : null; if (!el) return;
    var fn = ACT[el.getAttribute('data-act')]; if (fn) fn(el.dataset, el);
  });

  /* pijltjes: naar de dichtstbijzijnde tegel in die richting */
  function gap(a1, a2, b1, b2) { return b1 >= a2 ? b1 - a2 : a1 >= b2 ? a1 - b2 : 0; }
  function move(dir) {
    var list = focusables(), cur = document.activeElement;
    if (list.indexOf(cur) < 0) { focusDefault(); return; }
    var a = cur.getBoundingClientRect(), best = null, bs = Infinity;
    list.forEach(function (el) {
      if (el === cur) return; var b = el.getBoundingClientRect(), main, cross, off;
      if (dir === 'left') { if (b.right > a.left + 4) return; main = a.left - b.right; cross = gap(a.top, a.bottom, b.top, b.bottom); off = Math.abs((b.top + b.bottom) - (a.top + a.bottom)); }
      else if (dir === 'right') { if (b.left < a.right - 4) return; main = b.left - a.right; cross = gap(a.top, a.bottom, b.top, b.bottom); off = Math.abs((b.top + b.bottom) - (a.top + a.bottom)); }
      else if (dir === 'up') { if (b.bottom > a.top + 4) return; main = a.top - b.bottom; cross = gap(a.left, a.right, b.left, b.right); off = Math.abs((b.left + b.right) - (a.left + a.right)); }
      else { if (b.top < a.bottom - 4) return; main = b.top - a.bottom; cross = gap(a.left, a.right, b.left, b.right); off = Math.abs((b.left + b.right) - (a.left + a.right)); }
      var score = main + cross * 4 + off * 0.02;
      if (score < bs) { bs = score; best = el; }
    });
    if (best) { best.focus({ preventScroll: true }); if (best.scrollIntoView) best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (V === 'home') $('view').scrollTop = 0; }
  }
  var DIR = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Left: 'left', Right: 'right', Up: 'up', Down: 'down' };
  var KC = { 37: 'left', 39: 'right', 38: 'up', 40: 'down' };
  document.addEventListener('keydown', function (e) {
    lastKey = Date.now();
    if (idle) { e.preventDefault(); e.stopPropagation(); wake(); return; }
    if ($('pair').classList.contains('on')) return;
    var d = DIR[e.key] || KC[e.keyCode];
    if (d) { e.preventDefault(); move(d); return; }
    if (e.key === 'Escape' || e.key === 'Backspace' || e.key === 'GoBack' || e.key === 'BrowserBack' || e.keyCode === 461 || e.keyCode === 10009 || e.keyCode === 4) { e.preventDefault(); back(); return; }
    if ((e.key === 'Enter' || e.keyCode === 13 || e.keyCode === 23) && focusables().indexOf(document.activeElement) < 0) { e.preventDefault(); focusDefault(); }
  }, true);
  ['pointerdown', 'touchstart', 'mousemove'].forEach(function (ev) { document.addEventListener(ev, function (e) { lastKey = Date.now(); if (idle && ev !== 'mousemove') { e.preventDefault(); wake(); } }, { passive: false, capture: true }); });
  // focus mag nooit verdwijnen
  document.addEventListener('focusout', function () { setTimeout(function () { if (!idle && !touch && focusables().indexOf(document.activeElement) < 0 && S && S.paired && !$('pair').classList.contains('on')) focusDefault(); }, 60); });

  /* ---------- rust: na 10 minuten de sfeerfilm ---------- */
  var IDLE_MS = (+qs.get('idle') || 600) * 1000;
  function sleep() { if (idle || !S || !S.paired || $('pair').classList.contains('on')) return; idle = true; var v = $('idle').querySelector('video'); if (!v.getAttribute('src')) v.src = '/vid/film-1080.mp4'; $('idle').className = 'layer on'; var p = v.play(); if (p && p.catch) p.catch(function () {}); pauseVideo(); }
  function wake() { idle = false; lastKey = Date.now(); $('idle').className = 'layer'; try { $('idle').querySelector('video').pause(); } catch (e) {} if ($('ov').classList.contains('on')) closeOv(); goHome(true); focusDefault(); }
  setInterval(function () { if (!idle && Date.now() - lastKey > IDLE_MS) sleep(); }, 5000);

  /* ---------- start ---------- */
  setInterval(function () { tick(); if (S && S.paired && !idle) render(); }, 20000);
  setInterval(loadWx, 30 * 60000); loadWx();
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { lastKey = Date.now(); poll(); } });
  window.addEventListener('online', function () { poll(); });
  if (S && S.paired && sec) { document.documentElement.lang = lang(); render(true); }
  poll(true);
})();
