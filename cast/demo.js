/* Villa Amano TV · demo op /cast/?demo: voorbeeldgegevens, geen koppeling, niets wordt opgeslagen of besteld. */
{
  const mem = {}, ls = window.localStorage;
  try {
    const g = ls.getItem.bind(ls), s = ls.setItem.bind(ls), r = ls.removeItem.bind(ls);
    Storage.prototype.getItem = function (k) { return /^va_/.test(k) ? (k in mem ? mem[k] : null) : g(k); };
    Storage.prototype.setItem = function (k, v) { if (/^va_/.test(k)) mem[k] = String(v); else s(k, v); };
    Storage.prototype.removeItem = function (k) { if (/^va_/.test(k)) delete mem[k]; else r(k); };
  } catch (e) {}
}
/* Demo: vervangt de server (/api/ops) door voorbeeldgegevens, zodat de echte tv-app hier los draait. */
{
  const tz = 'Europe/Brussels';
  const today = new Date().toLocaleDateString('en-CA', { timeZone: tz });
  const addD = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const D = {
    v: 1, lang: 'nl', order: null,
    menus: [
      { id: 'classic', name: 'Amano Classic', tag: 'Meest gekozen', price: 25, items: ['Croissant & zuurdesembrood', 'Roerei of zachtgekookt ei', 'Lokale kaas & ham', 'Huisgemaakte confituur', 'Verse jus & koffie of thee'] },
      { id: 'green', name: 'Green & Light', tag: 'Vegetarisch', price: 25, items: ['Griekse yoghurt & granola', 'Seizoensfruit & bessen', 'Avocado op zuurdesem', 'Groene smoothie', 'Kruidenthee of matcha'] },
      { id: 'med', name: 'Ibiza Sunrise', tag: 'Mediterraan', price: 28, items: ['Shakshuka met feta', 'Hummus, olijven & pita', 'Gegrilde tomaat & kruiden', 'Granaatappel-yoghurt', 'Glas cava inbegrepen'] },
    ],
    extras: [
      { id: 'prosecco', name: 'Prosecco', price: 6.5 }, { id: 'jus', name: 'Vers geperst sinaasappelsap', price: 4.5 },
      { id: 'benedict', name: 'Eggs Benedict', price: 7 }, { id: 'bday', name: 'Verjaardagsverrassing', price: 12 },
    ],
  };
  const stay = { from: addD(today, -1), to: addD(today, 1), guests: 2, breakfast: true, depart: false };
  const app = (id, name, color, tv, web) => ({ id, name, icon: '', color, pkg: tv, scheme: '', web });
  const apps = [app('netflix', 'Netflix', '#b20710', 'com.netflix.ninja', 'https://www.netflix.com'), app('youtube', 'YouTube', '#c4302b', 'com.google.android.youtube.tv', 'https://www.youtube.com'),
    app('disney', 'Disney+', '#0b3d91', 'com.disney.disneyplus', 'https://www.disneyplus.com'), app('prime', 'Prime Video', '#00a8e1', 'com.amazon.amazon.video', 'https://www.primevideo.com'),
    app('spotify', 'Spotify', '#1db954', 'com.spotify.tv.android', 'https://open.spotify.com'), app('stremio', 'Stremio', '#5a3fd6', 'com.stremio.one', 'https://web.stremio.com')];
  const state = () => ({
    paired: true, v: D.v, now: Date.now(), today, hm: new Date().toLocaleTimeString('nl-BE', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }),
    screen: { room: 'sun', roomName: 'Sunstone', no: 3, title: 'Welkom, Jason', sub: 'Rest · Create · Be', bg: 'villa-avond', lines: ['Ontbijt van 7:30 tot 10:30', 'Pottery House open tot 22:00', 'Vragen? Open je portaal of spreek ons aan'], personal: true, first: 'Jason', custom: false },
    lang: D.lang, stay, apps, menus: D.menus, extras: D.extras, order: D.order,
    info: { wifiName: 'VillaAmano-Gast', wifiPass: 'restcreatebe', whatsapp: '', review: '', video: true, sound: false, pin: false },
    events: [], reset: false, msg: null,
  });
  const json = (o, status = 200) => Promise.resolve(new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } }));
  const real = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = (url, opt = {}) => {
    const u = String(url);
    if (u.includes('open-meteo')) return json({ current: { temperature_2m: 5.6, weather_code: 2 } });
    if (!u.includes('/api/ops')) return real ? real(url, opt) : Promise.reject(new Error('offline'));
    const a = new URL(u, 'https://x').searchParams.get('a'); let b = {}; try { b = JSON.parse(opt.body || '{}'); } catch (e) {}
    if (a === 'tv-pair-start') return json({ code: '482913', secret: 'demo' });
    if (a === 'tv-state') return json(state());
    if (a === 'tv-lang') { D.lang = b.lang; D.v++; return json({ ok: true }); }
    if (a === 'tv-order') {
      let left = stay.guests, incl = 0, total = 0;
      (b.items || []).forEach(i => { const m = D.menus.find(x => x.id === i.id); if (!m) return; const f = Math.min(left, i.qty); left -= f; incl += f; total += (i.qty - f) * m.price; });
      (b.extras || []).forEach(id => { const x = D.extras.find(e => e.id === id); if (x) total += x.price; });
      D.order = { id: 'VA-DEMO' + String(Date.now()).slice(-3), date: b.date, time: b.time, where: b.where, status: 'nieuw', total, included: incl, items: b.items, extras: b.extras };
      D.v++;
      // de "keuken" werkt de status bij, zodat je de tv live ziet volgen
      const id = D.order.id;
      setTimeout(() => { if (D.order && D.order.id === id) { D.order.status = 'bereiding'; D.v++; } }, 20000);
      setTimeout(() => { if (D.order && D.order.id === id) { D.order.status = 'geleverd'; D.v++; } }, 60000);
      return json({ ok: true, order: D.order });
    }
    return json({ ok: true });
  };
  try { localStorage.setItem('va_tv_s', 'demo'); } catch (e) {}
  const bar = () => { const d = document.createElement('div'); d.textContent = 'Demo · voorbeeldgegevens · bestellingen gaan nergens naartoe'; d.style.cssText = 'position:fixed;left:50%;bottom:1.6rem;transform:translateX(-50%);z-index:45;font:300 2rem Jost,sans-serif;color:#a99b88;background:rgba(16,13,11,.75);padding:.6rem 2rem;border-radius:99rem;border:.1rem solid #3a3029'; document.body.appendChild(d); };
  if (document.body) bar(); else document.addEventListener('DOMContentLoaded', bar);
  const _OPEN = { nl: 'In de kamer opent dit {n} op de tv', fr: 'Dans la chambre, ceci ouvre {n} sur la télé', en: 'In the room this opens {n} on the TV', de: 'Im Zimmer öffnet dies {n} am Fernseher' };
}
