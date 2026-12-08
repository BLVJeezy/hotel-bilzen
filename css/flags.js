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
  var F = { hidePrices: false, lockBooking: false, canBook: true };
  try { var c = JSON.parse(localStorage.getItem('va_flags') || 'null'); if (c) F = c; } catch (e) {}
  window.VAFlags = F;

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
    if (F.hidePrices) { scrub(document.head); scrub(document.body); watch(); } else restore();
    reveal();
  }
  var tok = null; try { tok = localStorage.getItem('va_g_t'); } catch (e) {}
  if (document.body) apply(); else document.addEventListener('DOMContentLoaded', apply);
  fetch('/api/ops?a=site-flags', { headers: tok ? { authorization: 'Bearer ' + tok } : {} })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      if (!j) return;
      F.hidePrices = !!j.hidePrices; F.lockBooking = !!j.lockBooking; F.canBook = j.canBook !== false;
      try { localStorage.setItem('va_flags', JSON.stringify(F)); } catch (e) {}
      apply();
    })
    .catch(function () {});
})();
