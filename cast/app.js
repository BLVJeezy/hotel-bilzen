/* Villa Amano TV · schermmotor voor Google TV, Android, iPhone/iPad en browser.
   Plain JS, geen framework. Navigatie: pijltjes, OK, Terug. Data: /api/ops?a=tv-state (elke 15 s). */
(function () {
  'use strict';
  var VER = '1.0.0', K = 'va_tv_s', KD = 'va_tv_d', KR = 'va_tv_rep';
  var Q = new URLSearchParams(location.search);
  var BR = window.AmanoTV || null;
  function br(fn) { try { return BR && typeof BR[fn] === 'function' ? BR[fn].apply(BR, [].slice.call(arguments, 1)) : undefined; } catch (e) { return undefined; } }
  var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var PLATFORM = Q.get('platform') || br('platform') || (ios ? 'ios' : 'web');
  if (['android-tv', 'android-mobile', 'appletv', 'web', 'ios'].indexOf(PLATFORM) < 0) PLATFORM = 'web';
  var BASE = location.origin.indexOf('localhost') > -1 || location.origin.indexOf('127.0.0.1') > -1 ? 'https://www.villa-amano.be' : location.origin;

  var S = { sec: null, d: null, sig: '', view: 'home', fm: {}, lang: 'nl', bf: null, last: Date.now(), idle: false, fast: 0, msgT: 0, wx: '', timer: 0, side: {}, resetGuided: false, resetBusy: false, pin: '', started: false };
  try { S.sec = localStorage.getItem(K); var c = localStorage.getItem(KD); if (c && S.sec) S.d = JSON.parse(c); } catch (e) {}
  if (S.d) S.lang = S.d.lang || 'nl';

  var $ = function (id) { return document.getElementById(id); };
  var V = $('view'), O = $('ovl');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function L() { return window.I18N[S.lang] || window.I18N.nl; }
  function t(k, v) { var s = L()[k]; if (s == null) s = window.I18N.nl[k]; if (s == null) return k; if (v) Object.keys(v).forEach(function (x) { s = s.split('{' + x + '}').join(v[x]); }); return s; }
  function eur(n) { return '€ ' + (Math.round(n * 100) / 100).toFixed(2).replace('.', ',').replace(',00', ''); }
  function hm() { try { return new Date().toLocaleTimeString('nl-BE', { timeZone: 'Europe/Brussels', hour: '2-digit', minute: '2-digit', hour12: false }); } catch (e) { var d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); } }
  function m(s) { var p = String(s).split(':'); return (+p[0]) * 60 + (+p[1]); }
  function addDays(d, n) { var x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function dayName(d) { var D = S.d; if (D && d === D.today) return t('today'); if (D && d === addDays(D.today, 1)) return t('tomorrow'); return new Date(d + 'T12:00:00Z').toLocaleDateString(L().loc, { weekday: 'long', day: 'numeric', month: 'long' }); }
  function qr(txt) { if (!window.qrcode || !txt) return ''; try { var q = window.qrcode(0, 'M'); q.addData(txt); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); } catch (e) { return ''; } }
  function toast(msg, ms) { var el = $('toast'); el.textContent = msg; el.className = 'on'; clearTimeout(el._t); el._t = setTimeout(function () { el.className = ''; }, ms || 3200); }

  /* ---------- vertalingen voor de standaardmenu's (enkel als de keuken ze niet zelf vertaalde) ---------- */
  var TAGS = { 'Meest gekozen': { fr: 'Le plus choisi', en: 'Most popular', de: 'Am beliebtesten' }, 'Vegetarisch': { fr: 'Végétarien', en: 'Vegetarian', de: 'Vegetarisch' }, 'Mediterraan': { fr: 'Méditerranéen', en: 'Mediterranean', de: 'Mediterran' } };
  var ITEMS = {
    classic: { first: 'Croissant & zuurdesembrood', fr: ['Croissant & pain au levain', 'Œufs brouillés ou mollet', 'Fromage & jambon locaux', 'Confiture maison', 'Jus frais & café ou thé'], en: ['Croissant & sourdough', 'Scrambled or soft-boiled egg', 'Local cheese & ham', 'Homemade jam', 'Fresh juice & coffee or tea'], de: ['Croissant & Sauerteigbrot', 'Rührei oder weiches Ei', 'Regionaler Käse & Schinken', 'Hausgemachte Konfitüre', 'Frischer Saft & Kaffee oder Tee'] },
    green: { first: 'Griekse yoghurt & granola', fr: ['Yaourt grec & granola', 'Fruits de saison & baies', 'Avocat sur pain au levain', 'Smoothie vert', 'Tisane ou matcha'], en: ['Greek yoghurt & granola', 'Seasonal fruit & berries', 'Avocado on sourdough', 'Green smoothie', 'Herbal tea or matcha'], de: ['Griechischer Joghurt & Granola', 'Saisonobst & Beeren', 'Avocado auf Sauerteig', 'Grüner Smoothie', 'Kräutertee oder Matcha'] },
    med: { first: 'Shakshuka met feta', fr: ['Shakshuka à la feta', 'Houmous, olives & pita', 'Tomate grillée & herbes', 'Yaourt à la grenade', 'Verre de cava'], en: ['Shakshuka with feta', 'Hummus, olives & pita', 'Grilled tomato & herbs', 'Pomegranate yoghurt', 'Glass of cava'], de: ['Shakshuka mit Feta', 'Hummus, Oliven & Pita', 'Gegrillte Tomate & Kräuter', 'Granatapfel-Joghurt', 'Glas Cava'] },
  };
  var EXTRAS = { jus: { fr: "Jus d'orange pressé", en: 'Freshly squeezed orange juice', de: 'Frisch gepresster Orangensaft' }, bday: { fr: "Surprise d'anniversaire", en: 'Birthday surprise', de: 'Geburtstagsüberraschung' } };
  function mName(x) { return (S.lang !== 'nl' && x['name_' + S.lang]) || (S.lang !== 'nl' && EXTRAS[x.id] && EXTRAS[x.id][S.lang]) || x.name; }
  function mItems(x) { if (S.lang === 'nl') return x.items || []; var tr = x['items_' + S.lang]; if (tr && tr.length) return tr; var f = ITEMS[x.id]; if (f && (x.items || [])[0] === f.first) return f[S.lang]; return x.items || []; }
  function mTag(s) { return (S.lang !== 'nl' && TAGS[s] && TAGS[s][S.lang]) || s || ''; }
  var MPHOTO = { classic: 'ontbijt-classic', green: 'ontbijt-green', med: 'ontbijt-med' };

  /* ---------- netwerk ---------- */
  function H() { return { 'x-tv': S.sec || '', 'x-tv-platform': PLATFORM, 'x-tv-version': VER, 'content-type': 'application/json' }; }
  function post(a, body) { return fetch('/api/ops?a=' + a, { method: 'POST', headers: H(), body: JSON.stringify(body || {}) }).then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || 'Fout'); e.why = j.why; throw e; } return j; }); }); }
  function offline(on) { var el = $('off'); el.textContent = t('offline'); el.className = on ? 'on' : ''; }
  function schedule(ms) { clearTimeout(S.timer); S.timer = setTimeout(poll, ms); }
  function pairStart() {
    fetch('/api/ops?a=tv-pair-start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(function (r) { return r.json(); }).then(function (j) {
      if (j.secret) { S.sec = j.secret; try { localStorage.setItem(K, S.sec); localStorage.removeItem(KD); } catch (e) {} showPair(j.code); }
      schedule(5000);
    }).catch(function () { offline(true); schedule(20000); });
  }
  function poll() {
    clearTimeout(S.timer);
    if (!S.sec) return pairStart();
    fetch('/api/ops?a=tv-state', { headers: H(), cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      offline(false);
      if (j.paired) { hidePair(); apply(j); schedule(Date.now() < S.fast ? 5000 : 15000); }
      else if (j.code) { showPair(j.code); schedule(5000); }
      else { S.sec = null; S.d = null; try { localStorage.removeItem(K); localStorage.removeItem(KD); } catch (e) {} pairStart(); }
    }).catch(function () { offline(true); if (!S.started && S.d) { S.started = true; render(); } schedule(30000); });
  }
  function apply(j) {
    var first = !S.started; S.started = true;
    var sig = JSON.stringify(Object.assign({}, j, { now: 0, hm: 0, msg: 0 }));
    var langChanged = j.lang !== (S.d && S.d.lang);
    S.d = j; if (langChanged || first) S.lang = j.lang || 'nl';
    try { localStorage.setItem(KD, JSON.stringify(j)); } catch (e) {}
    if (j.msg && j.msg.t !== S.msgT) { if (S.msgT || Date.now() - j.msg.t < 120e3) toast(j.msg.text, 10000); S.msgT = j.msg.t; }
    if (j.reset) handleReset(); else { S.resetGuided = false; }
    report();
    if (sig === S.sig && !first) return;
    S.sig = sig;
    if (S.view === 'bf' && S.bf && !S.bf.status && !first) return; // niet storen tijdens bestellen
    render();
  }

  /* ---------- weer (Open-Meteo, geen sleutel) ---------- */
  function wxIcon(c) { return c === 0 ? '☀' : c <= 2 ? '⛅' : c <= 3 ? '☁' : c <= 48 ? '🌫' : c <= 67 ? '🌧' : c <= 77 ? '❄' : c <= 82 ? '🌦' : '⛈'; }
  function weather() {
    fetch('https://api.open-meteo.com/v1/forecast?latitude=50.873&longitude=5.518&current=temperature_2m,weather_code&timezone=Europe%2FBrussels').then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.current) { S.wx = wxIcon(j.current.weather_code) + ' ' + Math.round(j.current.temperature_2m) + '°'; var el = $('wx'); if (el) el.textContent = S.wx; }
    }).catch(function () {});
  }
  function clock() {
    var ck = $('ck'), dt = $('dt'); if (!ck) return;
    var d = new Date(), o = { timeZone: 'Europe/Brussels' };
    try { ck.textContent = d.toLocaleTimeString(L().loc, Object.assign({ hour: '2-digit', minute: '2-digit', hour12: false }, o)); dt.textContent = d.toLocaleDateString(L().loc, Object.assign({ weekday: 'long', day: 'numeric', month: 'long' }, o)); } catch (e) { ck.textContent = hm(); }
  }

  /* ---------- achtergrond ---------- */
  function bgUrl(b) { return /^https:/.test(b || '') ? b : '/img/' + (b || 'villa-avond') + '.jpg'; }
  function background() {
    var D = S.d || {}, info = D.info || {}, v = $('bgv'), i = $('bgi');
    document.body.classList.toggle('sub', S.view !== 'home');
    if (info.video !== false && !S.idle) {
      if (!v.getAttribute('src')) { v.src = '/vid/hero-1080.mp4'; }
      var p = v.play(); if (p && p.catch) p.catch(function () {});
      v.className = 'on'; i.className = '';
    } else {
      v.pause(); v.className = ''; i.style.backgroundImage = 'url("' + bgUrl(D.screen && D.screen.bg) + '")'; i.className = 'on';
    }
    var a = $('amb');
    if (info.sound && S.view === 'home' && !S.idle) { if (!a.getAttribute('src')) a.src = '/vid/villa-amano-sfeer.mp3'; a.volume = 0.35; var q = a.play(); if (q && q.catch) q.catch(function () {}); } else if (!a.paused) a.pause();
  }

  /* ---------- schermen ---------- */
  function stay() { return S.d && S.d.stay; }
  function orderVisible() { var o = S.d && S.d.order; if (!o) return null; if (o.date === S.d.today && m(hm()) > m(o.time) + 60) return null; return o; }
  function stLabel(s) { return t({ nieuw: 'stNieuw', bereiding: 'stBereiding', geleverd: 'stGeleverd', geannuleerd: 'stGeannuleerd' }[s] || 'stNieuw'); }
  function departing() { var st = stay(); return !!(st && st.depart && hm() >= '07:00'); }
  function header(title, stp) {
    return '<div class="hd"><button class="f bk" data-id="back" data-act="back">← ' + esc(t('back')) + '</button><h2>' + esc(title) + '</h2>' + (stp ? '<span class="stp">' + esc(stp) + '</span>' : '<img class="mark" src="/img/logo_a.png" alt="">') + '</div>';
  }
  function initials(n) { var w = String(n).replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/); return (w.length > 1 ? w[0][0] + w[1][0] : String(n).slice(0, 1)).toUpperCase(); }
  /* App als cirkel: het echte icoon van de tv (of een eigen upload) in een rond kader, naam eronder. */
  /* Logo's die Villa Amano zelf aanleverde (cast/icons), per app-id; gaan voor op het icoon van de tv. */
  var LOGO = { netflix: '/cast/icons/netflix.png', youtube: '/cast/icons/youtube.png', prime: '/cast/icons/prime.png', spotify: '/cast/icons/spotify.png', disney: '/cast/icons/disney.png' };
  function appTile(a, idp) {
    if (LOGO[a.id]) a = Object.assign({}, a, { icon: LOGO[a.id] });
    var inner = a.icon ? '<img src="' + esc(a.icon) + '" alt="">' : '<i>' + esc(initials(a.name)) + '</i>';
    return '<button class="f app" data-id="' + idp + a.id + '" data-act="app" data-arg="' + esc(a.id) + '" aria-label="' + esc(a.name) + '"><span class="disc' + (a.icon ? ' ic' : '') + '" style="--ac:' + esc(a.color || '#2a221c') + '">' + inner + '</span><b>' + esc(a.name) + '</b></button>';
  }

  var VIEWS = {};
  VIEWS.home = function () {
    var D = S.d, sc = D.screen || {}, st = stay(), first = sc.first || '';
    var title = departing() ? (first ? t('thanks', { n: first }) : t('thanksAnon')) : sc.custom ? sc.title : first ? (S.lang === 'nl' && !/\{/.test(sc.title) ? sc.title : t('welcomeName', { n: first })) : (S.lang === 'nl' ? sc.title : t('welcome'));
    var lines = [];
    if (st && st.to === D.today) lines.push(t('coToday')); else if (st && st.to === addDays(D.today, 1)) lines.push(t('coTomorrow'));
    (S.lang === 'nl' && sc.lines && sc.lines.length ? sc.lines : [t('lineBreakfast'), t('linePottery')]).forEach(function (x) { lines.push(x); });
    lines = lines.slice(0, 3);
    var apps = (D.apps || []).slice(0, 6);
    var o = orderVisible(), bfSub = !st ? t('bfEmpty') : o ? t('ordered') + ' · ' + dayName(o.date) + ' ' + o.time + ' · <span class="st">' + esc(stLabel(o.status)) + '</span>' : esc(t('sBreakfast'));
    var dep = departing() && D.info && D.info.review ? '<div class="dep"><div class="qr" style="width:22rem;height:22rem;padding:1.4rem;background:#f6efe2;border-radius:1.4rem">' + qr(D.info.review) + '</div><span class="muted">' + esc(t('review')) + '</span></div>' : '';
    var big = function (id, act, img, b, s, dis) { return '<button class="f big' + (dis ? ' dis' : '') + '" data-id="big-' + id + '" data-act="' + act + '" style="background-image:url(/img/' + img + '.jpg)"><b>' + esc(b) + '</b><small>' + s + '</small></button>'; };
    return '<div class="top"><img class="logo" src="/img/logo_full.png" alt="Villa Amano"><div class="clock"><b id="ck"></b><span id="dt"></span><span class="wx" id="wx">' + esc(S.wx) + '</span></div></div>' +
      '<div class="hello"><div class="caps">' + esc(t('room')) + ' ' + ('0' + (sc.no || '')).slice(-2) + ' · ' + esc(sc.roomName || '') + '</div><h1>' + esc(title) + '</h1><div class="sub">' + esc(sc.sub || 'Rest · Create · Be') + '</div>' + dep +
      '<div class="strip">' + lines.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div></div>' +
      '<div class="lbl">' + esc(t('watch')) + '</div><div class="row">' + apps.map(function (a) { return appTile(a, 'app-'); }).join('') + '<button class="f app more" data-id="app-all" data-act="go" data-arg="apps"><span class="disc"><i>' + (D.apps || []).length + '</i></span><b>' + esc(t('allApps')) + '</b></button></div>' +
      '<div class="lbl">' + esc(t('villa')) + '</div><div class="row">' +
      big('bf', 'go-bf', 'ontbijt-classic', t('tBreakfast'), bfSub, !st) + big('villa', 'go', 'villa-poort', t('tVilla'), esc(t('sVilla'))) + big('today', 'go', 'terras', t('tToday'), esc(t('sToday'))) + big('contact', 'go', 'lounge', t('tContact'), esc(t('sContact'))) +
      '</div>' + (S.resetGuided ? '<button class="f staffbtn" data-id="staff" data-act="staff">' + esc(t('staffReset')) + '</button>' : '');
  };
  VIEWS.home.focus = function () {
    var D = S.d, st = stay(), h = hm(), tm = addDays(D.today, 1);
    var bf = st && ((h >= '06:00' && h < '10:30') || (h >= '18:00' && st.to === tm));
    return bf ? 'big-bf' : (D.apps && D.apps[0] ? 'app-' + D.apps[0].id : 'big-bf');
  };
  VIEWS.apps = function () {
    var A = S.d.apps || [];
    return header(t('allApps')) + '<div class="bd"><div class="grid">' + A.map(function (a) { return appTile(a, 'all-'); }).join('') + '</div></div>' ;
  };
  VIEWS.apps.focus = function () { var A = S.d.apps || []; return A[0] ? 'all-' + A[0].id : 'back'; };

  /* lijst + QR-paneel (Villa Amano, Vandaag & omgeving, Contact) */
  function listView(title, items, extra) {
    S.side = {}; items.forEach(function (x) { S.side[x.id] = x; });
    return header(title) + '<div class="bd"><div class="list">' + items.map(function (x) {
      return '<button class="f card" data-id="' + x.id + '" data-act="side"><span class="ic">' + (x.ic || '•') + '</span><span><b>' + esc(x.title) + '</b><small>' + esc(x.sub || '') + '</small></span>' + (x.km ? '<span class="km">' + esc(x.km) + '</span>' : '') + '</button>';
    }).join('') + (extra || '') + '</div><div class="side" id="side"></div></div>';
  }
  function setSide(id) {
    var x = S.side[id], el = $('side'); if (!x || !el) return;
    el.innerHTML = x.qr ? '<div class="qr">' + qr(x.qr) + '</div><b>' + esc(x.cap || x.title) + '</b>' + (x.big ? '<div class="big2">' + esc(x.big) + '</div>' : '') + (x.capSub ? '<p>' + esc(x.capSub) + '</p>' : '')
      : '<img src="/img/logo_a.png" alt="" style="height:12rem;opacity:.9"><b>' + esc(x.title) + '</b>' + (x.big ? '<div class="big2">' + esc(x.big) + '</div>' : '') + '<p>' + esc(x.sub || '') + '</p>';
  }
  VIEWS.villa = function () {
    var I = S.d.info || {}, portal = BASE + '/portaal/#kalender';
    var items = [
      I.wifiName ? { id: 'wifi', ic: '⌔', title: t('wifi'), sub: t('wifiNet') + ': ' + I.wifiName + (I.wifiPass ? ' · ' + t('wifiPass') + ': ' + I.wifiPass : ''), qr: 'WIFI:T:WPA;S:' + I.wifiName.replace(/([\\;,:"])/g, '\\$1') + ';P:' + (I.wifiPass || '').replace(/([\\;,:"])/g, '\\$1') + ';;', cap: t('wifiScan'), big: I.wifiPass } : { id: 'wifi', ic: '⌔', title: t('wifi'), sub: t('wifiSoon') },
      { id: 'in', ic: '◷', title: t('checkin') + ' · ' + t('checkout'), sub: t('checkinT') + ' · ' + t('checkoutT'), big: '11:00' },
      { id: 'well', ic: '♨', title: t('wellness'), sub: t('wellnessT'), qr: portal, cap: t('book') },
      { id: 'pot', ic: '◍', title: t('pottery'), sub: t('potteryT'), qr: portal, cap: t('book') },
      { id: 'park', ic: 'P', title: t('parking'), sub: t('parkingT') },
    ];
    var langs = '<div class="lbl" style="margin:1.6rem 0 0">' + esc(t('language')) + '</div><div class="langs">' + ['nl', 'fr', 'en', 'de'].map(function (l) { return '<button class="f chip' + (S.lang === l ? ' on' : '') + '" data-id="lang-' + l + '" data-act="lang" data-arg="' + l + '">' + esc(L().lang[l]) + '</button>'; }).join('') + '</div><p class="note" style="margin-top:1.2rem">🔒 ' + esc(t('privacy')) + '</p>';
    return listView(t('tVilla'), items, langs);
  };
  VIEWS.villa.focus = function () { return 'wifi'; };
  VIEWS.today = function () {
    var D = S.d, ev = (D.events || []).map(function (e, i) { return { id: 'ev' + i, ic: '✦', title: e.title, sub: dayName(e.date) + ' · ' + e.time + (e.price ? ' · ' + e.price : ''), qr: BASE + '/agenda', cap: t('scanEvent') }; });
    var route = function (q) { return 'https://www.google.com/maps/dir/?api=1&origin=' + encodeURIComponent('Wijsstraat 1, 3740 Bilzen') + '&destination=' + encodeURIComponent(q); };
    var tips = [['biesen', 'Alden Biesen', '5 km', 'Landcommanderij Alden Biesen, Bilzen'], ['tongeren', 'Tongeren', '10 km', 'Tongeren'], ['hasselt', 'Hasselt', '15 km', 'Japanse Tuin Hasselt'], ['maastricht', 'Maastricht', '20 km', 'Vrijthof Maastricht'], ['fietsen', 'Haspengouw', '0 km', 'Fietsknooppunt Bilzen']]
      .map(function (x) { return { id: 'tip-' + x[0], ic: '➚', title: x[1], sub: L().tips[x[0]] || window.I18N.nl.tips[x[0]], km: x[0] === 'fietsen' ? '🚲' : x[2], qr: route(x[3]), cap: t('scanRoute') }; });
    var head = '<div class="lbl" style="margin:0">' + esc(t('events')) + '</div>' + (ev.length ? '' : '<p class="note">' + esc(t('eventsNone')) + '</p>');
    var html = listView(t('tToday'), ev.concat(tips));
    return html.replace('<div class="list">', '<div class="list">' + head).replace('data-id="tip-biesen"', 'data-id="tip-biesen" data-lbl="1"').replace(/(<button class="f card" data-id="tip-biesen")/, '<div class="lbl" style="margin:1.2rem 0 0">' + esc(t('nearby')) + '</div>$1');
  };
  VIEWS.today.focus = function () { return (S.d.events || []).length ? 'ev0' : 'tip-biesen'; };
  VIEWS.contact = function () {
    var I = S.d.info || {}, wa = (I.whatsapp || '').replace(/[^\d]/g, '');
    var items = [{ id: 'mail', ic: '✉', title: t('mail'), sub: 'info@villa-amano.com', qr: 'mailto:info@villa-amano.com', cap: 'info@villa-amano.com' }];
    if (wa) items.push({ id: 'wa', ic: '✆', title: t('whatsapp'), sub: '+' + wa, qr: 'https://wa.me/' + wa, cap: t('whatsappScan') });
    items.push({ id: 'sos', ic: '!', title: t('emergency'), sub: '112', big: '112' });
    return listView(t('tContact'), items, '<p class="note" style="margin-top:1.2rem">' + esc(t('noReception')) + '</p>');
  };
  VIEWS.contact.focus = function () { return (S.d.info || {}).whatsapp ? 'wa' : 'mail'; };

  /* ---------- ontbijt ---------- */
  var TIMES = (function () { var o = []; for (var x = 450; x <= 630; x += 15) o.push(('0' + Math.floor(x / 60)).slice(-2) + ':' + ('0' + x % 60).slice(-2)); return o; })();
  function timesFor(date) { if (date !== S.d.today) return TIMES; var now = m(hm()); return TIMES.filter(function (x) { return m(x) >= now + 45; }); }
  function bfDates() {
    var D = S.d, st = D.stay, td = D.today, tm = addDays(td, 1), out = [];
    if (!st) return out;
    if (td > st.from && td <= st.to && hm() < '09:30' && timesFor(td).length) out.push(td);
    if (tm > st.from && tm <= st.to) out.push(tm);
    return out;
  }
  function bfStart(prefill) {
    var ds = bfDates(), o = prefill || {};
    var q = {}; (o.items || []).forEach(function (i) { q[i.id] = i.qty; });
    var x = {}; (o.extras || []).forEach(function (e) { x[e] = true; });
    var date = o.date && ds.indexOf(o.date) > -1 ? o.date : (ds.indexOf(addDays(S.d.today, 1)) > -1 ? addDays(S.d.today, 1) : ds[0]);
    S.bf = { step: 1, q: q, x: x, date: date, time: o.time || '08:30', where: o.where || 'kamer', err: '' };
    fixTime();
  }
  function fixTime() { var b = S.bf, ts = timesFor(b.date || ''); if (ts.indexOf(b.time) < 0) b.time = ts.indexOf('08:30') > -1 ? '08:30' : ts[0]; }
  function bfCalc() {
    var D = S.d, st = D.stay || {}, left = st.breakfast ? (st.guests || 1) : 0, lines = [], total = 0, incl = 0, n = 0;
    (D.menus || []).forEach(function (mn) { var q = S.bf.q[mn.id] || 0; if (!q) return; var f = Math.min(left, q); left -= f; incl += f; n += q; var amt = (q - f) * mn.price; total += amt; lines.push({ name: q + '× ' + mName(mn), amt: amt, free: f }); });
    (D.extras || []).forEach(function (x) { if (S.bf.x[x.id]) { total += x.price; lines.push({ name: mName(x), amt: x.price }); } });
    return { lines: lines, total: Math.round(total * 100) / 100, incl: incl, n: n };
  }
  function foot(left, btn) { return '<div class="foot"><div class="sum">' + left + '</div>' + btn + '</div>'; }
  VIEWS.bf = function () {
    var D = S.d, b = S.bf, st = D.stay;
    if (!b) { var o = orderVisible(); if (o) S.bf = { status: true }; else bfStart(); b = S.bf; }
    if (b.status) {
      var o2 = D.order;
      if (!o2) { bfStart(); return VIEWS.bf(); }
      var idx = { nieuw: 0, bereiding: 1, geleverd: 2 }[o2.status], steps = ['stNieuw', 'stBereiding', 'stGeleverd'];
      var track = o2.status === 'geannuleerd' ? '<div class="track"><span class="now">' + esc(stLabel('geannuleerd')) + '</span></div>' : '<div class="track">' + steps.map(function (k, i) { return (i ? '<i></i>' : '') + '<span class="' + (i < idx ? 'on' : i === idx ? 'now' : '') + '">' + esc(t(k)) + '</span>'; }).join('') + '</div>';
      return header(t('tBreakfast')) + '<div class="done"><h2>' + esc(b.just ? t('received') : t('ordered')) + '</h2><div style="font:300 4.4rem var(--serif);color:#d9cdb8">' + esc(dayName(o2.date)) + ' ' + esc(t('at')) + ' ' + esc(o2.time) + ' · ' + esc(o2.where === 'terras' ? t('onTerrace') : t('onRoom')) + '</div>' + track +
        '<div style="color:var(--muted)">' + (o2.total ? esc(t('onBill')) + ' · ' + eur(o2.total) : esc(t('freeIncl'))) + '</div><div style="display:flex;gap:2.4rem;margin-top:2rem"><button class="f cta" style="margin:0" data-id="home" data-act="back">' + esc(t('back')) + '</button>' +
        (o2.status === 'nieuw' ? '<button class="f btn" data-id="chg" data-act="bfchange">' + esc(t('change')) + '</button>' : '') + '</div></div>';
    }
    var ds = bfDates();
    if (!st || !ds.length) return header(t('tBreakfast')) + '<div class="done"><h2 style="font-size:6rem">' + esc(!st ? t('bfEmpty') : t('noDate')) + '</h2><button class="f cta" style="margin:2rem 0 0" data-id="home" data-act="back">' + esc(t('back')) + '</button></div>';
    var c = bfCalc(), stp = t('stepOf', { i: b.step });
    var err = b.err ? '<span class="msg">' + esc(b.err) + '</span>' : '';
    if (b.step === 1) {
      var info = st.breakfast ? '<span class="gr">' + esc(t('includedUpTo', { n: st.guests })) + '</span> · ' : '';
      return header(t('step1'), stp) + '<div class="bf">' + (D.menus || []).map(function (mn) {
        var q = b.q[mn.id] || 0;
        return '<div class="menu"><button class="f mc" data-id="m-' + mn.id + '" data-act="bfadd" data-arg="' + esc(mn.id) + '"><div class="ph" style="background-image:url(/img/' + (MPHOTO[mn.id] || 'ontbijt-classic') + '.jpg)">' + (mn.tag ? '<span class="tag">' + esc(mTag(mn.tag)) + '</span>' : '') + (q ? '<span class="q">' + q + '</span>' : '') + '</div><div class="tx"><h3>' + esc(mName(mn)) + '<em>' + (st.breakfast ? esc(t('included')) : eur(mn.price)) + '</em></h3><ul>' + mItems(mn).slice(0, 5).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div></button>' +
          '<div class="pm"><button class="f" data-id="ms-' + mn.id + '" data-act="bfsub" data-arg="' + esc(mn.id) + '" aria-label="−">−</button><button class="f" data-id="mp-' + mn.id + '" data-act="bfadd" data-arg="' + esc(mn.id) + '" aria-label="+">+</button></div></div>';
      }).join('') + '</div>' + foot(info + (c.n ? '<b>' + c.n + '×</b> · ' + (c.total ? eur(c.total) : esc(t('freeIncl'))) : esc(t('addHint'))) + ' ' + err, '<button class="f cta' + (c.n ? '' : ' dis') + '" data-id="next1" data-act="bfnext">' + esc(t('next')) + ' →</button>');
    }
    if (b.step === 2) {
      return header(t('step2'), stp) + '<div class="tg">' + (D.extras || []).map(function (x) { return '<button class="f tl' + (b.x[x.id] ? ' on' : '') + '" data-id="x-' + x.id + '" data-act="bfx" data-arg="' + esc(x.id) + '"><b>' + esc(mName(x)) + '</b><em>+ ' + eur(x.price) + '</em></button>'; }).join('') + '</div>' +
        foot(c.total ? esc(t('total')) + ' <b>' + eur(c.total) + '</b>' : esc(t('freeIncl')), '<button class="f cta" data-id="next2" data-act="bfnext">' + esc(t('next')) + ' →</button>');
    }
    if (b.step === 3) {
      var chip = function (act, val, label, on) { return '<button class="f chip' + (on ? ' on' : '') + '" data-id="' + act + '-' + val + '" data-act="' + act + '" data-arg="' + esc(val) + '">' + esc(label) + '</button>'; };
      return header(t('step3'), stp) + '<div class="wh"><div class="lbl">' + esc(t('date')) + '</div><div class="chips">' + ds.map(function (d) { return chip('bfdate', d, dayName(d) + ' · ' + new Date(d + 'T12:00:00Z').toLocaleDateString(L().loc, { day: 'numeric', month: 'short' }), d === b.date); }).join('') + '</div>' +
        '<div class="lbl">' + esc(t('time')) + '</div><div class="chips">' + timesFor(b.date).map(function (x) { return chip('bftime', x, x, x === b.time); }).join('') + '</div>' +
        '<div class="lbl">' + esc(t('place')) + '</div><div class="chips">' + chip('bfwhere', 'kamer', t('onRoom'), b.where === 'kamer') + chip('bfwhere', 'terras', t('onTerrace'), b.where === 'terras') + '</div></div>' +
        foot(esc(dayName(b.date)) + ' · <b>' + esc(b.time) + '</b> · ' + esc(b.where === 'terras' ? t('onTerrace') : t('onRoom')) + ' ' + err, '<button class="f cta" data-id="next3" data-act="bfnext">' + esc(t('next')) + ' →</button>');
    }
    return header(t('step4'), stp) + '<div class="sumv"><div class="card">' + c.lines.map(function (l) { return '<div class="ln"><span>' + esc(l.name) + '</span><span>' + (l.amt ? eur(l.amt) : esc(t('included'))) + '</span></div>'; }).join('') +
      '<div class="tot"><span>' + esc(t('total')) + '</span><span>' + (c.total ? eur(c.total) : esc(t('freeIncl'))) + '</span></div></div>' +
      '<div class="card"><div class="ln"><span>' + esc(t('date')) + '</span><span>' + esc(dayName(b.date)) + '</span></div><div class="ln"><span>' + esc(t('time')) + '</span><span>' + esc(b.time) + '</span></div><div class="ln"><span>' + esc(t('place')) + '</span><span>' + esc(b.where === 'terras' ? t('onTerrace') : t('onRoom')) + '</span></div>' +
      '<div class="ln" style="margin-top:auto;color:var(--muted)"><span>' + esc(c.total ? t('onBill') : '') + '</span><span></span></div></div></div>' +
      foot(b.busy ? esc(t('sending')) : err, '<button class="f cta' + (b.busy ? ' dis' : '') + '" data-id="order" data-act="bforder">' + esc(t('order')) + '</button>');
  };
  VIEWS.bf.focus = function () { var b = S.bf || {}; if (b.status) return 'home'; if (!S.d.stay || !bfDates().length) return 'home'; return b.step === 1 ? 'm-' + ((S.d.menus || [])[0] || {}).id : b.step === 2 ? 'next2' : b.step === 3 ? 'bftime-' + b.time : 'order'; };

  /* ---------- render en focus ---------- */
  function render(keepFocus) {
    if (!S.d) return;
    document.documentElement.lang = S.lang;
    br('setLang', S.lang);
    var prev = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.id : null;
    if (prev && V.contains(document.activeElement)) S.fm[S.view] = prev;
    V.innerHTML = VIEWS[S.view]();
    clock(); background();
    var want = (keepFocus !== false && S.fm[S.view]) || (VIEWS[S.view].focus && VIEWS[S.view].focus());
    var el = want && V.querySelector('[data-id="' + want + '"]');
    if (!el || el.classList.contains('dis') && !el.classList.contains('cta')) el = (VIEWS[S.view].focus && V.querySelector('[data-id="' + VIEWS[S.view].focus() + '"]')) || V.querySelector('.f');
    if (el && !O.firstChild) focusEl(el, true);
    var sd = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.id; if (sd && S.side[sd]) setSide(sd); else if ($('side')) setSide(Object.keys(S.side)[0]);
  }
  function go(view) {
    if (S.view === view) return;
    if (S.view === 'bf' || view === 'bf') { if (view === 'bf') S.bf = null; }
    S.fm[S.view] = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.id;
    S.view = view; if (view !== 'home') S.fm[view] = null;
    S.side = {};
    render();
  }
  function focusEl(el, instant) {
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    var box = el.closest('.grid,.list');
    if (box) { var r = el.getBoundingClientRect(), b = box.getBoundingClientRect(); if (r.bottom > b.bottom - 8) box.scrollTop += r.bottom - b.bottom + 24; else if (r.top < b.top + 8) box.scrollTop -= b.top - r.top + 24; }
    if (el.dataset.id && S.side[el.dataset.id]) setSide(el.dataset.id);
  }
  function layer() { return O.querySelector('.f') ? O : V; }
  function move(dir) {
    var list = [].slice.call(layer().querySelectorAll('.f')).filter(function (x) { return x.offsetParent !== null || x.classList.contains('staffbtn'); });
    var cur = document.activeElement;
    if (list.indexOf(cur) < 0) { var w = VIEWS[S.view].focus && V.querySelector('[data-id="' + VIEWS[S.view].focus() + '"]'); if (w && layer() === V) focusEl(w); else if (list[0]) focusEl(list[0]); return; }
    var r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, best = null, bs = Infinity;
    list.forEach(function (x) {
      if (x === cur) return;
      var q = x.getBoundingClientRect(), qx = q.left + q.width / 2, qy = q.top + q.height / 2, p, o;
      if (dir === 'r') { if (qx <= cx + 4 || q.left < r.right - r.width * 0.5) return; p = Math.max(0, q.left - r.right); o = (q.bottom < r.top || q.top > r.bottom) ? Math.min(Math.abs(q.top - r.bottom), Math.abs(r.top - q.bottom)) : 0; }
      if (dir === 'l') { if (qx >= cx - 4 || q.right > r.left + r.width * 0.5) return; p = Math.max(0, r.left - q.right); o = (q.bottom < r.top || q.top > r.bottom) ? Math.min(Math.abs(q.top - r.bottom), Math.abs(r.top - q.bottom)) : 0; }
      if (dir === 'd') { if (qy <= cy + 4 || q.top < r.bottom - r.height * 0.5) return; p = Math.max(0, q.top - r.bottom); o = (q.right < r.left || q.left > r.right) ? Math.min(Math.abs(q.left - r.right), Math.abs(r.left - q.right)) : 0; }
      if (dir === 'u') { if (qy >= cy - 4 || q.bottom > r.top + r.height * 0.5) return; p = Math.max(0, r.top - q.bottom); o = (q.right < r.left || q.left > r.right) ? Math.min(Math.abs(q.left - r.right), Math.abs(r.left - q.right)) : 0; }
      var s = p + o * 3 + (dir === 'u' || dir === 'd' ? Math.abs(qx - cx) : Math.abs(qy - cy)) * 0.1;
      if (s < bs) { bs = s; best = x; }
    });
    if (best) focusEl(best);
  }
  function back() {
    if (S.idle) { stopIdle(); return true; }
    if (O.firstChild) { closeSheet(); return true; }
    if (S.view === 'home') return false;
    if (S.view === 'bf' && S.bf && !S.bf.status && S.bf.step > 1) { S.bf.step--; S.bf.err = ''; S.fm.bf = null; render(); return true; }
    go('home'); return true;
  }
  window.amanoBack = function () { input(); return back(); };

  /* ---------- acties ---------- */
  function act(a, arg, el) {
    var b = S.bf;
    switch (a) {
      case 'back': back(); break;
      case 'go': go(arg || el.dataset.id.replace('big-', '')); break;
      case 'go-bf': if (!stay()) { toast(t('bfEmpty')); break; } go('bf'); break;
      case 'app': openApp(arg); break;
      case 'side': setSide(el.dataset.id); break;
      case 'lang': S.lang = arg; S.d.lang = arg; try { localStorage.setItem(KD, JSON.stringify(S.d)); } catch (e) {} post('tv-lang', { lang: arg }).catch(function () {}); render(); break;
      case 'bfadd': b.q[arg] = Math.min(6, (b.q[arg] || 0) + 1); b.err = ''; render(); break;
      case 'bfsub': b.q[arg] = Math.max(0, (b.q[arg] || 0) - 1); render(); break;
      case 'bfx': b.x[arg] = !b.x[arg]; render(); break;
      case 'bfdate': b.date = arg; fixTime(); render(); break;
      case 'bftime': b.time = arg; render(); break;
      case 'bfwhere': b.where = arg; render(); break;
      case 'bfnext': if (b.step === 1 && !bfCalc().n) { toast(t('noneYet')); break; } b.step++; b.err = ''; S.fm.bf = null; render(); break;
      case 'bfchange': var o = S.d.order; bfStart({ items: o.items, extras: o.extras, date: o.date, time: o.time, where: o.where }); render(); break;
      case 'bforder': placeOrder(); break;
      case 'staff': openPin(); break;
      case 'pin': pinKey(arg); break;
      case 'rsopen': br('openAppSettings', arg); break;
      case 'rsdone': post('tv-reset-done', { mode: PLATFORM === 'appletv' ? 'apple-guided' : 'guided', n: (S.d.apps || []).length }).then(function () { S.resetGuided = false; closeSheet(); toast('✓'); render(); }).catch(function (e) { toast(e.message); }); break;
    }
  }
  function placeOrder() {
    var b = S.bf; if (b.busy) return;
    var c = bfCalc(); if (!c.n) return;
    b.busy = true; b.err = ''; render();
    var items = (S.d.menus || []).filter(function (mn) { return b.q[mn.id]; }).map(function (mn) { return { id: mn.id, qty: b.q[mn.id] }; });
    post('tv-order', { items: items, extras: Object.keys(b.x).filter(function (k) { return b.x[k]; }), date: b.date, time: b.time, where: b.where }).then(function (j) {
      S.d.order = Object.assign({ items: items, extras: Object.keys(b.x).filter(function (k) { return b.x[k]; }) }, j.order);
      S.bf = { status: true, just: true }; S.fast = Date.now() + 120e3; S.fm.bf = null; render(); schedule(5000);
    }).catch(function (e) { b.busy = false; b.err = e.message || t('offline'); if (e.why === 'late') { b.step = 3; bfStart({ items: items, extras: Object.keys(b.x), where: b.where }); S.bf.step = 3; S.bf.err = t('tooLate'); } render(); });
  }
  function openApp(id) {
    var a = (S.d.apps || []).filter(function (x) { return x.id === id; })[0]; if (!a) return;
    if (PLATFORM === 'android-tv' || PLATFORM === 'android-mobile') { if (BR && BR.launchApp) { br('launchApp', a.pkg || '', a.web || ''); return; } }
    // browser, iPhone/iPad: weblink openen (iOS opent de app zelf als die universele links ondersteunt)
    if (a.web) { var w = window.open(a.web, '_blank'); if (!w) location.href = a.web; return; }
    toast(t('appleCard', { n: a.name }));
  }

  /* ---------- personeel: kamer resetten ---------- */
  function handleReset() {
    if (S.resetBusy || S.resetGuided) return;
    var pk = (S.d.apps || []).map(function (a) { return a.pkg; }).filter(Boolean);
    if (BR && BR.resetApps) {
      S.resetBusy = true;
      var r = {}; try { r = JSON.parse(br('resetApps', JSON.stringify(pk)) || '{}'); } catch (e) {}
      if (r.ok) { toast(t('resetAuto')); post('tv-reset-done', { mode: 'device-owner', n: r.n || pk.length }).catch(function () {}).then(function () { S.resetBusy = false; }); return; }
      S.resetBusy = false;
    }
    S.resetGuided = true; if (S.view === 'home') render();
  }
  function sheet(html, focusId) { O.innerHTML = '<div class="sheet"><div class="box">' + html + '</div></div>'; var el = O.querySelector('[data-id="' + focusId + '"]') || O.querySelector('.f'); if (el) focusEl(el); }
  function closeSheet() { O.innerHTML = ''; S.pin = ''; render(); }
  function openPin() {
    if (!(S.d.info || {}).pin) return openReset();
    S.pin = '';
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
    sheet('<h3>' + esc(t('pin')) + '</h3><div class="pinv" id="pinv"></div><div class="pad">' + keys.map(function (k) { return '<button class="f" data-id="k' + k + '" data-act="pin" data-arg="' + k + '">' + k + '</button>'; }).join('') + '</div>', 'k1');
  }
  function pinKey(k) {
    if (!/^\d$/.test(k) || S.pin.length >= 4) return;
    S.pin += k; $('pinv').textContent = '•'.repeat(S.pin.length);
    if (S.pin.length === 4) post('tv-pin', { pin: S.pin }).then(openReset).catch(function () { S.pin = ''; $('pinv').textContent = ''; toast(t('wrongPin')); });
  }
  function openReset() {
    var A = S.d.apps || [], android = !!(BR && BR.openAppSettings);
    sheet('<h3>' + esc(t('resetTitle')) + '</h3><p class="muted">' + esc(android ? t('resetGuide') : t('resetApple')) + '</p><div class="rl">' + A.map(function (a) { return '<div class="card"><b>' + esc(a.name) + '</b>' + (android && a.pkg ? '<button class="f btn" data-id="rs-' + a.id + '" data-act="rsopen" data-arg="' + esc(a.pkg) + '">' + esc(t('resetOpen')) + '</button>' : '') + '</div>'; }).join('') +
      '</div><button class="f cta" style="margin:1rem auto 0" data-id="rsdone" data-act="rsdone">' + esc(t('resetDone')) + '</button>', A[0] && android ? 'rs-' + A[0].id : 'rsdone');
  }

  /* ---------- koppelen ---------- */
  function showPair(code) {
    var p = $('pairbox');
    if (!p) { p = document.createElement('div'); p.id = 'pairbox'; p.className = 'pair'; document.body.appendChild(p); }
    p.innerHTML = '<img src="/img/logo_full.png" alt="Villa Amano"><p>Koppel deze tv in het Operations Center:<br>Meer → Smart TV → kies de kamer → Koppel tv</p><div class="code">' + esc(code) + '</div><p style="font-size:2.8rem;color:#8f8272">De code blijft 15 minuten geldig en vernieuwt daarna vanzelf.</p>';
  }
  function hidePair() { var p = $('pairbox'); if (p) p.remove(); }

  /* ---------- inactief: sfeerfilm ---------- */
  function input() { S.last = Date.now(); }
  function startIdle() {
    if (S.idle || !S.d || O.firstChild) return;
    S.idle = true; S.fm[S.view] = null; S.view = 'home'; S.bf = null;
    var el = document.createElement('div'); el.className = 'idle'; el.id = 'idle';
    el.innerHTML = '<video autoplay muted loop playsinline poster="/vid/film-poster.jpg" src="/vid/film-1080.mp4"></video><img src="/img/logo_full.png" alt=""><span>' + esc(t('idle')) + '</span>';
    document.body.appendChild(el); background();
    var v = el.querySelector('video'), p = v.play(); if (p && p.catch) p.catch(function () {});
  }
  function stopIdle() { var el = $('idle'); if (el) el.remove(); S.idle = false; S.fm.home = null; render(false); }
  setInterval(function () { if (!S.idle && Date.now() - S.last > 600e3 && !$('pairbox')) startIdle(); }, 15e3);

  /* ---------- geïnstalleerde apps doorgeven (Android) ---------- */
  function report() {
    if (!BR || !BR.installedApps || PLATFORM.indexOf('android') !== 0) return;
    var last = 0; try { last = +localStorage.getItem(KR) || 0; } catch (e) {}
    if (Date.now() - last < 864e5) return;
    try { localStorage.setItem(KR, String(Date.now())); } catch (e) {}
    var list = []; try { list = JSON.parse(br('installedApps') || '[]'); } catch (e) {}
    if (list.length) post('tv-apps-report', { list: list }).catch(function () { try { localStorage.removeItem(KR); } catch (e) {} });
  }

  /* ---------- invoer ---------- */
  var DIR = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', Left: 'l', Right: 'r', Up: 'u', Down: 'd' }, DIRC = { 37: 'l', 39: 'r', 38: 'u', 40: 'd' };
  document.addEventListener('keydown', function (e) {
    var k = e.key, c = e.keyCode;
    input();
    if (S.idle) { e.preventDefault(); stopIdle(); return; }
    var d = DIR[k] || DIRC[c];
    if (d) { e.preventDefault(); move(d); return; }
    if (k === 'Enter' || c === 13 || c === 23 || c === 66) { var a = document.activeElement; if (a && a.classList && a.classList.contains('f')) { e.preventDefault(); a.click(); } return; }
    if (/^\d$/.test(k) && O.querySelector('.pad')) { e.preventDefault(); pinKey(k); return; }
    if (k === 'Escape' || k === 'Backspace' || k === 'GoBack' || k === 'BrowserBack' || c === 461 || c === 10009 || c === 8 || c === 27) { e.preventDefault(); back(); }
  }, true);
  document.addEventListener('click', function (e) {
    input();
    if (S.idle) { stopIdle(); return; }
    var el = e.target.closest('[data-act]'); if (!el) return;
    e.preventDefault(); act(el.dataset.act, el.dataset.arg, el);
  });
  document.addEventListener('focusin', function (e) { var id = e.target && e.target.dataset && e.target.dataset.id; if (id && S.side[id]) setSide(id); });
  document.addEventListener('touchstart', function () { input(); document.body.classList.add('touch'); if (S.idle) stopIdle(); }, { passive: true });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { input(); poll(); } });
  if (PLATFORM === 'android-tv' || PLATFORM === 'appletv') document.body.classList.add('tv');

  /* ---------- start ---------- */
  setInterval(clock, 10e3);
  setInterval(function () { if (S.view === 'home' && S.d && !S.idle) { var o = !!orderVisible(), dp = departing(); if (o !== S._o || dp !== S._dp) { S._o = o; S._dp = dp; render(); } } }, 60e3);
  weather(); setInterval(weather, 30 * 60e3);
  if ('serviceWorker' in navigator && PLATFORM !== 'android-tv') navigator.serviceWorker.register('/cast/sw.js', { scope: '/cast/' }).catch(function () {});
  function boot() { if (!window.I18N) return setTimeout(boot, 50); if (S.d) { S.started = true; render(); } poll(); }
  boot();
})();
