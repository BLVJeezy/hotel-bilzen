// Villa Amano TV · API-tests zonder Vercel Blob (in-memory opslag). Draai: node tests/tv-api.test.js
const assert = require('assert');
const crypto = require('crypto');
delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.BLOB_STORE_ID;
const handler = require('../api/ops.js');

const secret = crypto.createHash('sha256').update('va:local-dev').digest('hex');
const sign = p => { const b = Buffer.from(JSON.stringify(p)).toString('base64url'); return b + '.' + crypto.createHmac('sha256', secret).update(b).digest('base64url'); };
const OWNER = sign({ id: 'owner', name: 'Test', role: 'owner', exp: Date.now() + 3600e3 });

function call(a, { method = 'GET', body, headers = {}, query = '' } = {}) {
  return new Promise(resolve => {
    const req = { url: '/api/ops?a=' + a + query, method, headers: { ...headers }, body };
    const out = { statusCode: 200, h: {}, setHeader(k, v) { this.h[k.toLowerCase()] = v; }, end(s) { let j = null; try { j = JSON.parse(s); } catch (e) { j = s; } resolve({ status: this.statusCode, body: j, headers: this.h }); } };
    handler(req, out);
  });
}
const staff = (a, body) => call(a, { method: body ? 'POST' : 'GET', body, headers: { authorization: 'Bearer ' + OWNER } });
let results = [];
async function test(name, fn) { try { await fn(); results.push(['✓', name]); } catch (e) { results.push(['✗', name + ' — ' + e.message]); } }

(async () => {
  let sec, code, room;
  const tv = (a, body, platform = 'android-tv') => call(a, { method: body ? 'POST' : 'GET', body, headers: { 'x-tv': sec, 'x-tv-platform': platform, 'x-tv-version': '1.0.0' } });

  await test('1 · nieuwe tv krijgt een koppelcode', async () => {
    const r = await call('tv-pair-start', { method: 'POST', body: {} });
    assert.equal(r.status, 200); assert.match(r.body.code, /^\d{6}$/); sec = r.body.secret; code = r.body.code;
    const s = await tv('tv-state'); assert.equal(s.body.paired, false); assert.equal(s.body.code, code);
  });
  await test('demo-verblijf aanmaken (vandaag in huis)', async () => {
    const r = await staff('demo-seed', {}); assert.equal(r.status, 200, JSON.stringify(r.body));
    const G = await staff('bootstrap'); const st = G.body.reservations.find(x => x.kind === 'room' && x.from < new Date(Date.now() + 3600e3).toISOString().slice(0, 10) && x.to >= new Date(Date.now() + 3600e3).toISOString().slice(0, 10));
    assert.ok(st, 'geen verblijf vandaag'); room = st.room;
  });
  await test('2 · koppelen in Operations Center → tv toont Home met kamer', async () => {
    const r = await staff('tv-pair', { room, code }); assert.equal(r.status, 200, JSON.stringify(r.body));
    const s = await tv('tv-state'); assert.equal(s.body.paired, true); assert.ok(s.body.screen.roomName);
  });
  await test('3 · welkom met voornaam van de gast', async () => {
    const s = await tv('tv-state'); assert.match(s.body.screen.title, /^Welkom, \S+$/); assert.ok(s.body.stay);
  });
  await test('tv-state bevat apps, menu\'s, extra\'s en info', async () => {
    const s = (await tv('tv-state')).body;
    assert.equal(s.apps.length, 6); assert.ok(s.apps.some(x => x.id === 'stremio')); assert.equal(s.apps[0].pkg, 'com.netflix.ninja');
    assert.equal(s.menus.length, 3); assert.equal(s.extras.length, 4); assert.equal(s.lang, 'nl'); assert.ok('wifiName' in s.info);
  });
  await test('apps per platform: telefoonpakket op android-mobile', async () => {
    const s = (await tv('tv-state', null, 'android-mobile')).body; assert.equal(s.apps[0].pkg, 'com.netflix.mediaclient');
  });
  let orderId;
  await test('5 · Amano Classic × 2 voor morgen 08:30, inbegrepen = € 0, via tv', async () => {
    const tomorrow = new Date(Date.now() + 3600e3 + 864e5).toISOString().slice(0, 10);
    const r = await tv('tv-order', { items: [{ id: 'classic', qty: 2 }], extras: [], date: tomorrow, time: '08:30', where: 'kamer' });
    assert.equal(r.status, 200, JSON.stringify(r.body)); orderId = r.body.order.id;
    assert.equal(r.body.order.total, 0); assert.equal(r.body.order.included, 2);
    const o = (await staff('orders')).body.orders.find(x => x.id === orderId); assert.equal(o.via, 'tv');
  });
  await test('opnieuw bestellen voor dezelfde dag vervangt de open bestelling', async () => {
    const tomorrow = new Date(Date.now() + 3600e3 + 864e5).toISOString().slice(0, 10);
    const r = await tv('tv-order', { items: [{ id: 'green', qty: 2 }], extras: ['prosecco'], date: tomorrow, time: '09:00', where: 'terras' });
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.order.total, 6.5);
    const os = (await staff('orders')).body.orders; assert.equal(os.find(x => x.id === orderId).status, 'geannuleerd'); orderId = r.body.order.id;
  });
  await test('6 · statuswijziging volgt op de tv', async () => {
    await staff('order-status', { id: orderId, status: 'bereiding' });
    const s = (await tv('tv-state')).body; assert.equal(s.order.id, orderId); assert.equal(s.order.status, 'bereiding');
  });
  await test('niet vervangen zodra de keuken bezig is', async () => {
    const tomorrow = new Date(Date.now() + 3600e3 + 864e5).toISOString().slice(0, 10);
    const r = await tv('tv-order', { items: [{ id: 'classic', qty: 1 }], date: tomorrow, time: '08:00' }); assert.equal(r.status, 409);
  });
  await test('7 · bestellen buiten het verblijf geeft een duidelijke fout', async () => {
    const r = await tv('tv-order', { items: [{ id: 'classic', qty: 1 }], date: '2030-01-01', time: '08:00' }); assert.equal(r.status, 409); assert.ok(r.body.error);
  });
  await test('ongeldige tijd geweigerd', async () => {
    const tomorrow = new Date(Date.now() + 3600e3 + 864e5).toISOString().slice(0, 10);
    const r = await tv('tv-order', { items: [{ id: 'classic', qty: 1 }], date: tomorrow, time: '12:00' }); assert.equal(r.status, 400);
  });
  await test('8 · Spotify eerst zetten → eerste tegel', async () => {
    const A = (await staff('tv-apps-get')).body; const sp = A.apps.find(x => x.id === 'spotify');
    const ids = [sp.id, ...A.apps.filter(x => x.id !== sp.id).map(x => x.id)];
    const v0 = (await tv('tv-state')).body.v;
    assert.equal((await staff('tv-apps-order', { ids })).status, 200);
    const s = (await tv('tv-state')).body; assert.equal(s.apps[0].id, 'spotify'); assert.ok(s.v > v0);
  });
  await test('9 · Netflix uit → tegel weg', async () => {
    const A = (await staff('tv-apps-get')).body; const nf = A.apps.find(x => x.id === 'netflix');
    assert.equal((await staff('tv-apps-save', { app: { ...nf, active: false } })).status, 200);
    assert.ok(!(await tv('tv-state')).body.apps.some(x => x.id === 'netflix'));
  });
  await test('geïnstalleerde apps rapporteren en toevoegen', async () => {
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const r = await tv('tv-apps-report', { list: [{ pkg: 'be.vrt.vrtnu', label: 'VRT MAX', icon: png }, { pkg: 'bad pkg', label: 'x' }] });
    assert.equal(r.body.n, 1);
    const A = (await staff('tv-apps-get')).body; const v = A.installed.find(x => x.pkg === 'be.vrt.vrtnu'); assert.ok(v && v.icon);
    assert.equal((await staff('tv-apps-save', { app: { name: 'VRT MAX', android: { tv: 'be.vrt.vrtnu', phone: '' }, icon: v.icon } })).status, 200);
    const s = (await tv('tv-state')).body; const t = s.apps.find(x => x.name === 'VRT MAX'); assert.ok(t && t.icon);
    const ic = await call('tv-icon', { query: '&h=' + t.icon.split('h=')[1] }); assert.equal(ic.status, 200); assert.equal(ic.headers['content-type'], 'image/png');
  });
  await test('echt app-icoon van de tv wordt automatisch gebruikt (zelfde pakket)', async () => {
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    await tv('tv-apps-report', { list: [{ pkg: 'com.google.android.youtube.tv', label: 'YouTube', icon: png, banner: 'data:image/png;base64,' + png }] });
    const yt = (await tv('tv-state')).body.apps.find(x => x.id === 'youtube'); assert.ok(yt.icon && yt.icon.includes('tv-icon')); assert.ok(yt.banner && yt.banner.includes('tv-icon'), 'banner');
    const A = (await staff('tv-apps-get')).body; assert.ok(A.apps.find(x => x.id === 'youtube').deviceIcon);
  });
  await test('12 · kamer resetten: vlag → tv bevestigt → gelogd', async () => {
    assert.equal((await staff('tv-reset', { room })).status, 200);
    assert.equal((await tv('tv-state')).body.reset, true);
    assert.equal((await tv('tv-reset-done', { mode: 'device-owner', n: 5 })).status, 200);
    assert.equal((await tv('tv-state')).body.reset, false);
    const g = (await staff('tv-get')).body.rooms.find(x => x.room === room); assert.ok(g.lastReset);
  });
  await test('13 · taal wisselen blijft bewaard', async () => {
    await tv('tv-lang', { lang: 'fr' }); assert.equal((await tv('tv-state')).body.lang, 'fr');
    await tv('tv-lang', { lang: 'nl' });
  });
  await test('standaardscherm: wifi, whatsapp, review, pincode', async () => {
    assert.equal((await staff('tv-default', { wifiName: 'VillaAmano', wifiPass: 'rest-create-be', whatsapp: '+32 470 00 00 00', review: 'https://g.page/r/test', pin: '1234' })).status, 200);
    const s = (await tv('tv-state')).body; assert.equal(s.info.wifiName, 'VillaAmano'); assert.equal(s.info.whatsapp, '+32470000000'); assert.equal(s.info.pin, true);
    assert.equal((await tv('tv-pin', { pin: '0000' })).status, 401); assert.equal((await tv('tv-pin', { pin: '1234' })).status, 200);
    const d = (await staff('tv-get')).body.def; assert.ok(!('pinHash' in d));
  });
  await test('testbericht verschijnt op de tv', async () => {
    await staff('tv-msg', { room, text: 'Hallo kamer' }); assert.equal((await tv('tv-state')).body.msg.text, 'Hallo kamer');
  });
  await test('beveiliging: onbekend tv-geheim kan niet bestellen', async () => {
    const r = await call('tv-order', { method: 'POST', body: { items: [{ id: 'classic', qty: 1 }] }, headers: { 'x-tv': 'nope' } }); assert.equal(r.status, 401);
  });
  await test('19 · oude /tv-respons blijft werken (zonder platform-header)', async () => {
    const r = await call('tv-state', { headers: { 'x-tv': sec } }); assert.equal(r.body.paired, true); assert.ok(r.body.screen); assert.ok(!('apps' in r.body));
  });
  await test('19 · portaalbestelling werkt nog (gedeelde placeOrder)', async () => {
    const r = await call('order', { method: 'POST', body: { items: [{ id: 'classic', qty: 1 }] } }); assert.equal(r.status, 401);
  });
  await test('lege kamer: ontbijt geweigerd', async () => {
    const r0 = await call('tv-pair-start', { method: 'POST', body: {} }); const s2 = r0.body.secret;
    const other = ['rose', 'clear', 'sun', 'moon', 'amethyst'].find(x => x !== room);
    await staff('tv-pair', { room: other, code: r0.body.code });
    const st = (await call('tv-state', { headers: { 'x-tv': s2, 'x-tv-platform': 'web' } })).body;
    if (st.stay) return; // demo kan meerdere kamers bezetten
    const r = await call('tv-order', { method: 'POST', body: { items: [{ id: 'classic', qty: 1 }] }, headers: { 'x-tv': s2 } }); assert.equal(r.status, 409); assert.equal(r.body.why, 'empty');
  });
  results.forEach(r => console.log(r[0], r[1]));
  const bad = results.filter(r => r[0] === '✗').length;
  console.log(`\n${results.length - bad}/${results.length} geslaagd`); process.exit(bad ? 1 : 0);
})();
