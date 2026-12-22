// Villa Amano · website-schakelaars uit het Operations Center (Beheer → Website).
// 1) Prijzen verbergen: elk bedrag (€ …) wordt "op aanvraag", ook in later geladen blokken.
// 2) Reserveren vergrendelen: de reserveerknoppen tonen een melding; de server weigert ook zelf.
(function () {
  if (window.VAFlags) return;
  var path = location.pathname;
  if (/^\/(portaal|va-team-7q4k|beheer|factuur|cast|tv)(\/|$|\.html)/.test(path)) return;
  var lang = (document.documentElement.lang || 'nl').slice(0, 2);
  var L = {
    nl: { ask: 'op aanvraag', t: 'Online reserveren kan nu even niet', p: 'We nemen momenteel geen online reservaties aan. Wil je verblijven of heb je een vraag? Mail ons, we helpen je graag persoonlijk.', b: 'Mail ons', c: 'Sluiten' },
    fr: { ask: 'sur demande', t: 'Réservation en ligne momentanément indisponible', p: 'Nous ne prenons pas de réservations en ligne pour le moment. Écrivez-nous, nous vous aidons personnellement.', b: 'Nous écrire', c: 'Fermer' },
    en: { ask: 'on request', t: 'Online booking is paused', p: 'We are not taking online bookings right now. Send us an email and we will gladly help you personally.', b: 'Email us', c: 'Close' },
    de: { ask: 'auf Anfrage', t: 'Online-Buchung derzeit nicht möglich', p: 'Wir nehmen derzeit keine Online-Buchungen an. Schreiben Sie uns, wir helfen gern persönlich.', b: 'E-Mail senden', c: 'Schließen' }
  }[lang] || null;
  L = L || { ask: 'op aanvraag', t: 'Online reserveren kan nu even niet', p: 'We nemen momenteel geen online reservaties aan. Mail ons, we helpen je graag persoonlijk.', b: 'Mail ons', c: 'Sluiten' };
  var MAIL = 'info@villa-amano.be';
  var NDEF = 'Opening mei/juni 2027';
  var F = { hidePrices: false, lockBooking: false, canBook: true, notice: { on: true, text: NDEF } };
  try { var c = JSON.parse(localStorage.getItem('va_flags') || 'null'); if (c) F = c; } catch (e) {}
  if (!F.notice) F.notice = { on: true, text: NDEF };
  if (F.hideAgenda === undefined) F.hideAgenda = true;
  window.VAFlags = F;

  // ---------- openingsmelding + digitale impressies ----------
  var NT = {
    nl: { open: NDEF, imp: 'De beelden zijn digitale impressies: ze geven een idee, het uiteindelijke resultaat zal er anders uitzien.' },
    fr: { open: 'Ouverture mai/juin 2027', imp: 'Les images sont des impressions numériques : elles donnent une idée, le résultat final sera différent.' },
    en: { open: 'Opening May/June 2027', imp: 'Images are digital impressions: they give an idea, the final result will look different.' },
    de: { open: 'Eröffnung Mai/Juni 2027', imp: 'Die Bilder sind digitale Impressionen: Sie vermitteln einen Eindruck, das Endergebnis wird anders aussehen.' }
  }[lang] || null;
  NT = NT || { open: NDEF, imp: 'De beelden zijn digitale impressies: ze geven een idee, het uiteindelijke resultaat zal er anders uitzien.' };
  function notice2() {
    ['vaOpen', 'vaBar'].forEach(function (id) { var o = document.getElementById(id); if (o) o.remove(); });
    var root = document.documentElement, n = F.notice || {};
    if (n.on === false || !document.body) { root.classList.remove('va-n'); return; }
    var txt = (!n.text || n.text === NDEF) ? NT.open : n.text;
    if (!document.getElementById('vaOpenCss')) {
      var st = document.createElement('style'); st.id = 'vaOpenCss';
      st.textContent = '#vaBar{position:fixed;inset:0 0 auto;z-index:25;background:#e6b866;color:#14100d;text-align:center;padding:calc(7px + env(safe-area-inset-top)) 16px 8px;font:400 13px/1.35 Jost,system-ui,sans-serif;box-shadow:0 6px 24px #0006}#vaBar b{font:500 19px/1.2 "Cormorant Garamond",Georgia,serif;letter-spacing:.02em;margin-right:12px;white-space:nowrap}#vaBar span{opacity:.86}' +
        'html.va-n body{padding-top:var(--vaN,44px)}html.va-n header{top:var(--vaN,44px)}html.va-n .hero .hero-in{padding-top:190px}html.va-n .hero{min-height:calc(100vh - var(--vaN,44px));min-height:calc(100svh - var(--vaN,44px))}' +
        '#vaOpen{margin:0 0 22px}#vaOpen{max-width:100%}#vaOpen b{display:inline-block;white-space:nowrap;font:400 clamp(24px,3vw,38px)/1.1 "Cormorant Garamond",Georgia,serif;color:#14100d;background:#e6b866;padding:.28em .7em .34em;border-radius:999px;box-shadow:0 10px 40px #0007}#vaOpen.bar{margin:0;padding:calc(104px + env(safe-area-inset-top)) 22px 6px;text-align:center}' +
        '#vaBar .s{display:none}@media(max-width:1000px){#vaBar b,#vaBar .l{display:none}#vaBar .s{display:inline}#vaBar{white-space:nowrap}}@media(max-width:700px){#vaBar{font-size:12.5px}#vaOpen{margin-bottom:16px}html.va-n .hero .hero-in{padding-top:150px}}';
      document.head.appendChild(st);
    }
    // 1) vaste balk bovenaan, op elke pagina en bij het scrollen
    var bar = document.createElement('div'); bar.id = 'vaBar'; bar.setAttribute('role', 'note');
    var bb = document.createElement('b'); bb.textContent = txt; var sp = document.createElement('span'); sp.className = 'l'; sp.textContent = NT.imp;
    var ss = document.createElement('span'); ss.className = 's'; ss.textContent = String(NT.imp).split(':')[0].trim() + '.';
    bar.appendChild(bb); bar.appendChild(sp); bar.appendChild(ss); document.body.appendChild(bar);
    root.classList.add('va-n');
    var fit = function () { root.style.setProperty('--vaN', bar.offsetHeight + 'px'); };
    fit(); if (!notice2.on) { notice2.on = 1; window.addEventListener('resize', function () { var b2 = document.getElementById('vaBar'); if (b2) root.style.setProperty('--vaN', b2.offsetHeight + 'px'); }); }
    setTimeout(fit, 600);
    // 2) groot in het eerste beeld van de pagina
    var el = document.createElement('div'); el.id = 'vaOpen';
    var b = document.createElement('b'); b.textContent = txt; el.appendChild(b);
    var fitPill = function () { b.style.fontSize = ''; var w = el.clientWidth, n = 0; if (!w) return; var fs = parseFloat(getComputedStyle(b).fontSize); while (b.offsetWidth > w && fs > 15 && n++ < 40) { fs -= 1; b.style.fontSize = fs + 'px'; } };
    setTimeout(fitPill, 0); setTimeout(fitPill, 700); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitPill); window.addEventListener('resize', fitPill);
    var host = document.querySelector('.hero .hero-in') || document.querySelector('.phero .wrap');
    if (host) { var before = host.querySelector('h1'); var cap = host.querySelector('.caps'); if (cap && cap.parentNode === host) before = cap; host.insertBefore(el, before && before.parentNode === host ? before : host.firstChild); }
    else { var h1 = document.querySelector('main h1'); if (h1) { h1.parentNode.insertBefore(el, h1); return; } var m = document.querySelector('main'); if (!m) return; el.className = 'bar'; m.insertBefore(el, m.firstChild); }
  }

  // ---------- agenda en data verbergen tot de opening ----------
  var AT = { nl: ['Agenda volgt bij de opening', 'Onze workshops, brunches en retreatdagen kondigen we aan zodra de openingsdatum vastligt.', 'Terug naar de website'], fr: ['L\u2019agenda suivra \u00e0 l\u2019ouverture', 'Nous annoncerons nos ateliers et \u00e9v\u00e9nements d\u00e8s que la date d\u2019ouverture sera fix\u00e9e.', 'Retour au site'], en: ['Agenda follows at opening', 'We will announce our workshops and events as soon as the opening date is set.', 'Back to the website'] }[lang] || null;
  AT = AT || ['Agenda volgt bij de opening', 'Onze workshops, brunches en retreatdagen kondigen we aan zodra de openingsdatum vastligt.', 'Terug naar de website'];
  function agenda2() {
    var root = document.documentElement, on = !!F.hideAgenda; root.classList.toggle('va-noag', on);
    if (!document.getElementById('vaAgCss')) { var st = document.createElement('style'); st.id = 'vaAgCss';
      st.textContent = 'html.va-noag #agenda,html.va-noag a[href="/agenda"],html.va-noag a[href="#agenda"],html.va-noag a[href^="/agenda/"],html.va-noag li:has(>a[href="/agenda"]),html.va-noag li:has(>a[href="#agenda"]),html.va-noag .ni:has(>a[href="/agenda"]),html.va-noag p:has(>a.link[href^="/agenda"]){display:none!important}#vaAgOff{min-height:70vh;display:grid;place-items:center;text-align:center;padding:200px 22px 90px}#vaAgOff h1{font:400 clamp(34px,5vw,58px)/1.1 "Cormorant Garamond",Georgia,serif;margin:0 0 16px}#vaAgOff p{max-width:520px;margin:0 auto 26px;color:#cfc3b0;font-size:17px;line-height:1.6}';
      document.head.appendChild(st); }
    if (!/^\/agenda(\/|$)/.test(location.pathname)) return;
    var m = document.querySelector('main'), off = document.getElementById('vaAgOff'); if (!m) return;
    if (on && !off) { [].forEach.call(m.children, function (c) { c.setAttribute('data-ag', '1'); c.style.display = 'none'; });
      off = document.createElement('section'); off.id = 'vaAgOff'; off.innerHTML = '<div><h1></h1><p></p><a class="btn gold" href="/"></a></div>';
      off.querySelector('h1').textContent = AT[0]; off.querySelector('p').textContent = AT[1]; off.querySelector('a').textContent = AT[2]; m.appendChild(off); }
    if (!on && off) { off.remove(); [].forEach.call(m.querySelectorAll('[data-ag]'), function (c) { c.style.display = ''; c.removeAttribute('data-ag'); }); }
  }

  // ---------- prijzen ----------
  var PR = /(?:(?:vanaf|à partir de|a partir de|from|ab)\s+)?(?:€\s?\d[\d.,]*(?:\s?[-–]\s?€?\s?\d[\d.,]*)?|\d[\d.,]*\s?€)(?:\s?(?:p\.\s?p\.|pp\b|per\s+(?:nacht|persoon|ochtend|dag|maand|kamer|night|person|day|month)|par\s+(?:nuit|personne|jour|mois)|\/\s?(?:nacht|maand|nuit|night|mois|month|p\.p\.)|eenmalig|unique|[×x]\s?\d+\s?(?:nachten|nacht|nights?|nuits?|nächte|nacht|personen|persons?|pers\.?)))*/gi;
  var ORIG = []; // [node, oude tekst] of [el, attr, oude waarde] om terug te zetten zonder herladen
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, INPUT: 1, SELECT: 1, OPTION: 1, TITLE: 1 };
  function scrub(root) {
    if (!F.hidePrices || !root) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, list = [];
    while ((n = w.nextNode())) { var pn = n.parentNode; if (pn && (!SKIP[pn.nodeName] || (pn.nodeName === 'SCRIPT' && pn.type === 'application/ld+json')) && /€/.test(n.nodeValue)) list.push(n); }
    list.forEach(function (t) {
      PR.lastIndex = 0;
      var v = t.nodeValue.replace(PR, L.ask).replace(new RegExp('(' + L.ask + ')(\\s*[·,/+]?\\s*' + L.ask + ')+', 'g'), '$1');
      if (v !== t.nodeValue) { ORIG.push([t, t.nodeValue]); t.nodeValue = v; }
    });
    // attributen met een prijs (aria-label, title)
    (root.querySelectorAll ? root.querySelectorAll('[aria-label*="€"],[title*="€"]') : []).forEach(function (el) {
      ['aria-label', 'title'].forEach(function (a) { var x = el.getAttribute(a); if (x && /€/.test(x)) { PR.lastIndex = 0; ORIG.push([el, a, x]); el.setAttribute(a, x.replace(PR, L.ask)); } });
    });
  }
  function restore() { mo.disconnect(); ORIG.reverse().forEach(function (o) { if (o.length === 2) o[0].nodeValue = o[1]; else o[0].setAttribute(o[1], o[2]); }); ORIG = []; }
  function reveal() { document.documentElement.classList.remove('va-np-wait'); }
  var pend = false;
  var mo = new MutationObserver(function () { if (pend || !F.hidePrices) return; pend = true; requestAnimationFrame(function () { pend = false; mo.disconnect(); scrub(document.body); watch(); }); });
  function watch() { mo.observe(document.body, { childList: true, subtree: true, characterData: true }); }

  // ---------- reserveren ----------
  var dlg = null;
  function notice() {
    if (!dlg) {
      dlg = document.createElement('div');
      dlg.id = 'vaLock';
      dlg.innerHTML = '<style>#vaLock{position:fixed;inset:0;z-index:2000;display:grid;place-items:center;background:#0a0807cc;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);padding:16px}#vaLock .bx{max-width:440px;width:100%;background:#14100d;color:#efe6d6;border:1px solid #e6b86655;border-radius:22px;padding:26px 24px;font-family:Jost,system-ui,sans-serif;box-shadow:0 30px 90px #000a}#vaLock h3{font:300 26px/1.15 "Cormorant Garamond",Georgia,serif;margin:0 0 10px}#vaLock p{margin:0 0 20px;color:#cbbfae;line-height:1.55;font-size:15px}#vaLock .r{display:flex;gap:10px;flex-wrap:wrap}#vaLock a,#vaLock button{flex:1;min-height:46px;border-radius:999px;font:500 14px Jost,system-ui,sans-serif;cursor:pointer;display:grid;place-items:center;text-decoration:none}#vaLock a{background:#e6b866;color:#14100d;border:0}#vaLock button{background:transparent;color:#efe6d6;border:1px solid #ffffff33}</style>' +
        '<div class="bx" role="dialog" aria-modal="true" aria-labelledby="vaLockT"><h3 id="vaLockT">' + L.t + '</h3><p>' + L.p + '</p><div class="r"><a href="mailto:' + MAIL + '">' + L.b + '</a><button type="button">' + L.c + '</button></div></div>';
      dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.nodeName === 'BUTTON') dlg.remove(); });
    }
    document.body.appendChild(dlg);
    var b = dlg.querySelector('a'); if (b) b.focus();
  }
  var GO = '#vGo,#rtGo,#rtBarGo,.bk-q,.cf-book';
  function blocked() { return F.lockBooking && !F.canBook; }
  document.addEventListener('click', function (e) {
    if (!blocked()) return;
    var t = e.target && e.target.closest && e.target.closest(GO);
    if (!t) return;
    e.preventDefault(); e.stopImmediatePropagation(); notice();
  }, true);
  document.addEventListener('submit', function (e) {
    if (!blocked()) return;
    var f = e.target;
    if (!f || f.id === 'authForm' || !f.closest || !f.closest('#boeken,#roomBook')) return;
    e.preventDefault(); e.stopImmediatePropagation(); notice();
  }, true);

  // ---------- laden ----------
  function apply() {
    document.documentElement.classList.toggle('va-np', !!F.hidePrices);
    document.documentElement.classList.toggle('va-lock', blocked());
    notice2();
    agenda2();
    if (F.hidePrices) { scrub(document.head); scrub(document.body); watch(); } else restore();
    reveal();
  }
  var tok = null; try { tok = localStorage.getItem('va_g_t'); } catch (e) {}
  if (document.body) apply(); else document.addEventListener('DOMContentLoaded', apply);
  fetch('/api/ops?a=site-flags', { headers: tok ? { authorization: 'Bearer ' + tok } : {} })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      if (!j) return;
      F.hidePrices = !!j.hidePrices; F.lockBooking = !!j.lockBooking; F.canBook = j.canBook !== false; F.notice = j.notice || { on: true, text: NDEF }; F.hideAgenda = j.hideAgenda !== false;
      try { localStorage.setItem('va_flags', JSON.stringify(F)); } catch (e) {}
      apply();
    })
    .catch(function () {});
})();
