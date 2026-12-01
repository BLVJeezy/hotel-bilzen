// Villa Amano TV · API-tests tegen de handler met de in-memory store (geen Blob, geen netwerk).
// Draaien: node test/tv-api.test.js
delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.BLOB_STORE_ID; delete process.env.RESEND_API_KEY;
const handler = require('../api/ops.js');
const T = handler._test;
const mails = [];
if (T.mail.capture) T.mail.capture((to, subject) => { mails.push({ to, subject }); return { id: 'test' }; });

let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✕ ' + name + (extra !== undefined ? ' → ' + JSON.stringify(extra) : '')); } };
function call(a, { method, body, headers, query } = {}) {
  return new Promise(resolve => {
    const req = { url: '/api/ops?a=' + a + (query ? '&' + query : ''), method: method || (body ? 'POST' : 'GET'), headers: { 'x-forwarded-for': '10.0.0.' + (1 + Math.floor(Math.random() * 200)), ...(headers || {}) }, body: body || undefined, on() {} };
    const res = { statusCode: 200, h: {}, setHeader(k, v) { this.h[k] = v; }, end(d) { let j; try { j = JSON.parse(d); } catch (e) { j = d; } resolve({ code: this.statusCode, j }); } };
    handler(req, res);
  });
}
const staff = role => ({ authorization: 'Bearer ' + T.sign({ id: 'owner', name: 'Test ' + role, role, exp: Date.now() + 3600e3 }) });
const OWN = staff('owner');
const day = n => { const d = new Date(T.today() + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const at = (date, hhmm) => () => new Date(date + 'T' + hhmm + ':00+01:00').getTime(); // wintertijd in Bilzen

(async () => {
  console.log('1 · Nieuwe tv krijgt een koppelcode');
  const p = await call('tv-pair-start', { method: 'POST', body: {} });
  ok(p.code === 200 && /^\d{6}$/.test(p.j.code) && p.j.secret.length > 20, 'code van 6 cijfers + geheim', p.j);
  const TV = { 'x-tv': p.j.secret, 'x-tv-platform': 'android-tv', 'x-tv-version': '1.0.0' };
  let s = await call('tv-state', { headers: TV });
  ok(s.j.paired === false && s.j.code === p.j.code, 'niet gekoppeld: toont dezelfde code');
  s = await call('tv-state', { headers: { 'x-tv': 'bestaat-niet-bestaat-niet-xx' } });
  ok(s.j.paired === false && s.j.expired === true, 'onbekend geheim: opnieuw koppelen');

  console.log('2 · Koppelen in het Operations Center');
  let r = await call('tv-pair', { body: { room: 'sun', code: '000000' }, headers: OWN });
  ok(r.code === 400, 'foute code geweigerd');
  r = await call('tv-pair', { body: { room: 'sun', code: p.j.code }, headers: OWN });
  ok(r.code === 200, 'juiste code gekoppeld', r.j);
  s = await call('tv-state', { headers: TV });
  ok(s.j.paired && s.j.screen.roomName === 'Sunstone' && s.j.screen.no === 3, 'tv toont Home met kamernaam');
  ok(s.j.stay === null && s.j.screen.personal === false && /Welkom/.test(s.j.screen.title), 'lege kamer: algemene welkom, geen verblijf');
  ok(s.j.apps.length === 5 && s.j.apps[0].id === 'netflix' && s.j.apps[0].pkg === 'com.netflix.ninja', '5 start-apps met Google TV-pakket', s.j.apps.map(x => x.pkg));
  ok(s.j.menus.length === 3 && s.j.extras.length === 4 && s.j.menus[0].img === 'ontbijt-classic', "3 menu's + 4 extra's uit de menus-store");
  const same = await call('tv-state', { headers: TV, query: 'v=' + s.j.v });
  ok(same.j.same === true && !same.j.screen, 'poll met bekende v: lichte respons');
  const ph = await call('tv-state', { headers: { ...TV, 'x-tv-platform': 'android-mobile' } });
  ok(ph.j.apps[0].pkg === 'com.netflix.mediaclient', 'telefoon krijgt het telefoonpakket');
  const ap = await call('tv-state', { headers: { ...TV, 'x-tv-platform': 'appletv' } });
  ok(ap.j.apps[0].pkg === '' && ap.j.apps[0].scheme === 'nflx://', 'Apple TV krijgt het URL-schema');

  console.log('7a · Bestellen met een lege kamer');
  r = await call('tv-order', { body: { date: day(1), time: '08:30', items: [{ id: 'classic', qty: 2 }] }, headers: TV });
  ok(r.code === 409 && /verblijf/.test(r.j.error), 'duidelijke melding, geen bestelling', r.j);

  console.log('3 · Reservatie voor Jason vandaag in die kamer');
  const reg = await call('g-register', { body: { email: 'jason@example.test', password: 'geheim123', name: 'Jason Testgast' } });
  const GU = { authorization: 'Bearer ' + reg.j.token };
  const v0 = (await call('tv-state', { headers: TV })).j.v;
  r = await call('g-reserve', { body: { kind: 'room', room: 'sun', from: day(0), to: day(2), guests: 2, extras: { ontbijt: true } }, headers: GU });
  ok(r.code === 200, 'reservatie gemaakt', r.j);
  const resId = r.j.reservation.id;
  const chk = await call('tv-state', { headers: TV, query: 'v=' + v0 });
  ok(!chk.j.same && chk.j.screen.title === 'Welkom, Jason', 'tv toont "Welkom, Jason" bij de volgende poll', chk.j.screen && chk.j.screen.title);
  ok(chk.j.screen.firstName === 'Jason' && !JSON.stringify(chk.j).includes('Testgast'), 'alleen de voornaam, geen familienaam in de respons');
  ok(chk.j.stay && chk.j.stay.from === day(0) && chk.j.stay.to === day(2) && chk.j.stay.guests === 2 && chk.j.stay.breakfast === true, 'verblijf: data, 2 gasten, ontbijt inbegrepen');
  ok(!JSON.stringify(chk.j).includes(resId) && !JSON.stringify(chk.j).includes('example.test'), 'geen reservatienummer of e-mail naar de tv');

  console.log('5 · Amano Classic × 2 voor morgen 08:30 op de kamer');
  T.setNow(at(day(0), '14:00'));
  mails.length = 0;
  r = await call('tv-order', { body: { date: day(1), time: '08:30', where: 'kamer', items: [{ id: 'classic', qty: 2 }], extras: [] }, headers: TV });
  ok(r.code === 200 && r.j.total === 0 && r.j.included === 2, 'besteld: € 0, 2 inbegrepen', r.j);
  const orderId = r.j.id;
  let ords = (await call('orders', { headers: staff('keuken') })).j.orders;
  let o = ords.find(x => x.id === orderId);
  ok(o && o.via === 'tv' && o.roomName === 'Sunstone' && o.status === 'nieuw' && o.time === '08:30', 'staat bij Bestellingen (keukenrol), gemarkeerd via tv', o);
  if (T.mail.capture) ok(mails.some(m => /Ontbijt/.test(m.subject) && [].concat(m.to).includes('info@villa-amano.com')), 'mail naar het personeel', mails);
  s = await call('tv-state', { headers: TV });
  ok(s.j.order && s.j.order.id === orderId && s.j.order.status === 'nieuw', 'tv toont de bestelling met status nieuw');

  console.log('5b · Opnieuw bestellen vervangt de open bestelling; betalende extra komt op de kamerrekening');
  r = await call('tv-order', { body: { date: day(1), time: '09:00', where: 'terras', items: [{ id: 'classic', qty: 1 }, { id: 'med', qty: 2 }], extras: ['prosecco'] }, headers: TV });
  ok(r.code === 200 && r.j.included === 2 && r.j.total === 28 + 6.5, '1 Classic + 2 Ibiza Sunrise + prosecco: 2 inbegrepen, € 34,50', r.j);
  const order2 = r.j.id;
  ords = (await call('orders', { headers: OWN })).j.orders;
  ok(ords.find(x => x.id === orderId).status === 'geannuleerd' && ords.filter(x => x.date === day(1) && x.status !== 'geannuleerd').length === 1, 'één open bestelling per kamer per dag');
  let me = (await call('g-me', { headers: GU })).j;
  const charges = me.reservations.find(x => x.id === resId).charges || [];
  ok(charges.length === 1 && charges[0].amount === 34.5, 'één post van € 34,50 op het verblijf', charges);

  console.log('6 · Status volgt het Operations Center');
  const vb = (await call('tv-state', { headers: TV })).j.v;
  r = await call('order-status', { body: { id: order2, status: 'bereiding' }, headers: staff('keuken') });
  s = await call('tv-state', { headers: TV, query: 'v=' + vb });
  ok(r.code === 200 && !s.j.same && s.j.order.status === 'bereiding', 'tv ziet "in bereiding" bij de volgende poll', s.j.order);
  r = await call('tv-order', { body: { date: day(1), time: '09:30', items: [{ id: 'green', qty: 1 }] }, headers: TV });
  ok(r.code === 409, 'in bereiding: vervangen kan niet meer', r.j);
  await call('order-status', { body: { id: order2, status: 'geleverd' }, headers: OWN });
  s = await call('tv-state', { headers: TV });
  ok(s.j.order.status === 'geleverd', 'tv ziet "geleverd"');

  console.log('7b · Bestellen buiten het verblijf en tijdregels');
  T.mem.tv.data.rooms.sun.ord = []; // teller van de limiet (10 per uur) terug op nul
  r = await call('tv-order', { body: { date: day(0), time: '08:30', items: [{ id: 'classic', qty: 1 }] }, headers: TV });
  ok(r.code === 409, 'aankomstdag zelf: geweigerd', r.j);
  r = await call('tv-order', { body: { date: day(3), time: '08:30', items: [{ id: 'classic', qty: 1 }] }, headers: TV });
  ok(r.code === 409, 'na vertrekdag: geweigerd', r.j);
  r = await call('tv-order', { body: { date: day(2), time: '11:00', items: [{ id: 'classic', qty: 1 }] }, headers: TV });
  ok(r.code === 400, 'tijdstip buiten 07:30–10:30: geweigerd');
  r = await call('tv-order', { body: { date: day(2), time: '08:30', items: [] }, headers: TV });
  ok(r.code === 400, 'geen menu gekozen: geweigerd');
  T.setNow(at(day(2), '08:00'));
  r = await call('tv-order', { body: { date: day(2), time: '08:30', items: [{ id: 'classic', qty: 1 }] }, headers: TV });
  ok(r.code === 400, 'vandaag, minder dan 45 minuten vooraf: geweigerd', r.j);
  r = await call('tv-order', { body: { date: day(2), time: '09:00', items: [{ id: 'classic', qty: 1 }] }, headers: TV });
  ok(r.code === 200, 'vandaag vóór 09:30, 60 minuten vooraf: aanvaard (vertrekdag)', r.j);
  T.setNow(at(day(2), '09:40'));
  r = await call('tv-order', { body: { date: day(2), time: '10:30', items: [{ id: 'classic', qty: 1 }] }, headers: TV });
  ok(r.code === 400, 'vandaag na 09:30: geweigerd');
  T.setNow(null);

  console.log('Limiet · max 10 bestelpogingen per uur per tv');
  T.mem.tv.data.rooms.sun.ord = [];
  let codes = [];
  for (let i = 0; i < 11; i++) codes.push((await call('tv-order', { body: { date: day(3), time: '08:30', items: [{ id: 'classic', qty: 1 }] }, headers: TV })).code);
  ok(codes.slice(0, 10).every(c => c === 409) && codes[10] === 429, 'de 11e poging binnen het uur krijgt 429', codes);
  T.mem.tv.data.rooms.sun.ord = [];

  console.log('Veiligheid · een tv ziet alleen zijn eigen kamer');
  const p2 = await call('tv-pair-start', { method: 'POST', body: {} });
  await call('tv-pair', { body: { room: 'rose', code: p2.j.code }, headers: OWN });
  const TV2 = { 'x-tv': p2.j.secret, 'x-tv-platform': 'web' };
  s = await call('tv-state', { headers: TV2 });
  ok(s.j.screen.roomName === 'Rose Quartz' && s.j.stay === null && s.j.order === null && !JSON.stringify(s.j).includes('Jason'), 'andere tv: geen gast, geen bestelling van Sunstone');
  r = await call('tv-order', { body: { date: day(1), time: '08:30', items: [{ id: 'classic', qty: 1 }] }, headers: TV2 });
  ok(r.code === 409, 'andere tv kan niet bestellen voor Sunstone');
  r = await call('tv-order', { body: { date: day(1), time: '08:30', items: [{ id: 'classic', qty: 1 }] } });
  ok(r.code === 401, 'zonder tv-geheim: 401');
  r = await call('tv-apps-get', { headers: staff('receptie') });
  ok(r.code === 403, 'apps beheren: alleen de eigenaar');
  r = await call('tv-get', { headers: staff('keuken') });
  ok(r.code === 403, 'keuken ziet de Smart TV-pagina niet');

  console.log('8 · Spotify toevoegen uit de lijst met geïnstalleerde apps en vooraan zetten');
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  r = await call('tv-apps-report', { body: { apps: [{ pkg: 'be.vrt.vrtnu', label: 'VRT MAX', icon: png }, { pkg: 'com.netflix.ninja', label: 'Netflix', icon: png }, { pkg: '<bad>', label: 'x' }, { pkg: 'be.streamz.app', label: 'Streamz', icon: 'data:text/html;base64,AAAA' }] }, headers: TV });
  ok(r.code === 200 && r.j.n === 3, 'tv meldt geïnstalleerde apps (ongeldige geweigerd)', r.j);
  let apps = (await call('tv-apps-get', { headers: OWN })).j;
  ok(apps.installed.length === 3 && apps.installed.find(x => x.pkg === 'be.vrt.vrtnu').icon === png && apps.installed.find(x => x.pkg === 'be.streamz.app').icon === '', 'Operations Center ziet de lijst; ongeldig icoon gewist');
  const v1 = (await call('tv-state', { headers: TV })).j.v;
  r = await call('tv-apps-save', { body: { app: { name: 'VRT MAX', icon: png, android: { tv: 'be.vrt.vrtnu' } } }, headers: OWN });
  ok(r.code === 200, 'app opgeslagen', r.j);
  apps = (await call('tv-apps-get', { headers: OWN })).j;
  const vrt = apps.apps.find(x => x.name === 'VRT MAX'), spot = apps.apps.find(x => x.id === 'spotify');
  r = await call('tv-apps-save', { body: { order: [spot.id, vrt.id, ...apps.apps.filter(x => x !== spot && x !== vrt).map(x => x.id)] }, headers: OWN });
  s = await call('tv-state', { headers: TV, query: 'v=' + v1 });
  ok(!s.j.same && s.j.apps[0].id === 'spotify' && s.j.apps[1].name === 'VRT MAX' && s.j.apps[1].icon === png, 'tv: Spotify eerst, VRT MAX tweede (v verhoogd)', s.j.apps && s.j.apps.map(x => x.name));
  ok(s.j.apps.find(x => x.id === 'netflix').icon === png, 'start-app krijgt het icoon dat de tv zelf meldde');

  console.log('9 · Netflix uitzetten');
  const v2 = s.j.v;
  await call('tv-apps-save', { body: { app: { id: 'netflix', active: false } }, headers: OWN });
  s = await call('tv-state', { headers: TV, query: 'v=' + v2 });
  ok(!s.j.same && !s.j.apps.some(x => x.id === 'netflix') && s.j.apps.length === 5, 'Netflix-tegel weg bij de volgende poll');
  r = await call('tv-apps-save', { body: { app: { name: 'Leeg' } }, headers: OWN });
  ok(r.code === 400, 'app zonder pakket of link geweigerd');
  r = await call('tv-apps-save', { body: { app: { name: 'Alleen roze', web: 'https://example.com', rooms: ['rose'] } }, headers: OWN });
  s = await call('tv-state', { headers: TV });
  const s2 = await call('tv-state', { headers: TV2 });
  ok(!s.j.apps.some(x => x.name === 'Alleen roze') && s2.j.apps.some(x => x.name === 'Alleen roze'), 'app per kamer: alleen op de gekozen tv');
  const del = (await call('tv-apps-get', { headers: OWN })).j.apps.find(x => x.name === 'Alleen roze');
  r = await call('tv-apps-delete', { body: { id: del.id }, headers: OWN });
  ok(r.code === 200 && !(await call('tv-state', { headers: TV2 })).j.apps.some(x => x.name === 'Alleen roze'), 'app verwijderd');

  console.log('12 · Kamer resetten');
  r = await call('tv-reset', { body: { room: 'sun' }, headers: staff('receptie') });
  s = await call('tv-state', { headers: TV });
  ok(r.code === 200 && s.j.reset === true && s.j.resetApps.some(x => x.pkg === 'com.netflix.ninja'), 'tv krijgt reset: true met de lijst apps', s.j.resetApps);
  r = await call('tv-pin', { body: { pin: '9999' }, headers: TV });
  ok(r.code === 401, 'foute personeels-pincode geweigerd');
  r = await call('tv-pin', { body: { pin: '1234' }, headers: TV });
  ok(r.code === 200, 'juiste personeels-pincode aanvaard');
  r = await call('tv-reset-done', { body: { cleared: ['com.netflix.ninja', 'com.disney.disneyplus'], mode: 'owner' }, headers: TV });
  s = await call('tv-state', { headers: TV });
  const tg = (await call('tv-get', { headers: OWN })).j;
  const sun = tg.rooms.find(x => x.room === 'sun');
  ok(s.j.reset === false && sun.lastReset && sun.lastReset.n === 2 && !sun.resetPending, 'reset bevestigd en gewist');
  const boot = (await call('bootstrap', { headers: OWN })).j;
  ok(boot.log.some(l => /app-logins gewist/.test(l.text)), 'reset staat in het logboek');
  ok(sun.platform === 'android-tv' && sun.version === '1.0.0' && sun.online && sun.guest === 'Jason' && sun.lang === 'nl', 'kamerstatus: online, toesteltype, versie, gast, taal', sun);

  console.log('13 · Taal, standaardscherm en testbericht');
  r = await call('tv-room', { body: { room: 'sun', lang: 'fr' }, headers: OWN });
  s = await call('tv-state', { headers: TV });
  ok(s.j.lang === 'fr', 'taal per kamer instelbaar');
  r = await call('tv-default', { body: { wifiName: 'VillaAmano-Guest', wifiPass: 'rest&create', whatsapp: '+32 470 12 34 56', review: 'https://g.page/r/test/review', video: false, pin: '4321' }, headers: OWN });
  s = await call('tv-state', { headers: TV });
  ok(s.j.info.wifiName === 'VillaAmano-Guest' && s.j.info.wifiPass === 'rest&create' && s.j.info.whatsapp === '+32470123456' && s.j.info.review === 'https://g.page/r/test/review' && s.j.info.video === false, 'wifi, WhatsApp, reviewlink en video-schakelaar op de tv', s.j.info);
  ok((await call('tv-pin', { body: { pin: '4321' }, headers: TV })).code === 200, 'nieuwe personeels-pincode werkt');
  r = await call('tv-default', { body: { wifiName: 'x' }, headers: staff('receptie') });
  ok((await call('tv-state', { headers: TV })).j.info.wifiName === 'VillaAmano-Guest', 'receptie kan de wifi niet wijzigen');
  r = await call('tv-room', { body: { room: 'sun', test: true }, headers: staff('receptie') });
  s = await call('tv-state', { headers: TV });
  ok(s.j.msg && /Testbericht/.test(s.j.msg.text), 'testbericht komt op de tv');
  r = await call('menus-save', { body: { menus: [{ id: 'classic', active: true, name: 'Amano Classic', tag: 'Meest gekozen', items: ['Croissant'], price: 25, name_fr: 'Amano Classique', items_fr: ['Croissant et pain au levain'] }], extras: [] }, headers: OWN });
  s = await call('tv-state', { headers: TV });
  ok(s.j.menus[0].name_fr === 'Amano Classique' && s.j.menus[0].items_fr[0] === 'Croissant et pain au levain', 'menuvertalingen opgeslagen en naar de tv');

  console.log('Check-out · scherm terug naar standaard, reset gevraagd');
  T.mem.guests.data.reservations.find(x => x.id === resId).to = day(1); // morgen vertrek: uitchecken mag vanaf de dag ervoor
  r = await call('g-checkout', { body: { id: resId }, headers: GU });
  s = await call('tv-state', { headers: TV });
  ok(r.code === 200 && s.j.stay === null && s.j.screen.personal === false && s.j.reset === true && s.j.lang === 'nl', 'na uitchecken: geen gast, reset: true, taal terug naar NL', { c: r.j, stay: s.j.stay, reset: s.j.reset, lang: s.j.lang });

  console.log('19 · Bestaande portaalbestelling werkt nog');
  const reg2 = await call('g-register', { body: { email: 'anna@example.test', password: 'geheim123', name: 'Anna Portaal' } });
  const GU2 = { authorization: 'Bearer ' + reg2.j.token };
  r = await call('g-reserve', { body: { kind: 'room', room: 'moon', from: day(0), to: day(2), guests: 2, extras: {} }, headers: GU2 });
  r = await call('order', { body: { date: day(1), time: '08:00', where: 'terras', items: [{ id: 'green', qty: 2 }], extras: ['jus'], diet: ['glutenvrij'], note: 'Graag stil kloppen' }, headers: GU2 });
  ok(r.code === 200 && r.j.total === 54.5 && r.j.included === 0 && r.j.roomName === 'Moonstone' && r.j.room === 4, 'portaal: 2× Green & Light + jus = € 54,50', r.j);
  o = (await call('orders', { headers: OWN })).j.orders.find(x => x.id === r.j.id);
  ok(o && !o.via && o.diet[0] === 'glutenvrij' && o.note === 'Graag stil kloppen', 'portaalbestelling zonder tv-label, met dieet en opmerking');
  r = await call('order', { body: { date: day(1), items: [{ id: 'green', qty: 1 }] } });
  ok(r.code === 401, 'portaal zonder login: 401');
  r = await call('menus');
  ok(r.code === 200 && r.j.menus.length === 3, 'publieke menu-API ongewijzigd');
  r = await call('tv-unpair', { body: { room: 'rose' }, headers: OWN });
  s = await call('tv-state', { headers: TV2 });
  ok(s.j.paired === false, 'ontkoppelen werkt nog');

  console.log(`\n${pass} geslaagd, ${fail} mislukt`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
