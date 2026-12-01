// Operations Center · Smart TV-pagina, Apps-beheer en "via tv"-bestellingen in een headless browser. Draaien: node test/ops-shots.js
const fs = require('fs'), path = require('path'), os = require('os');
const { start, handler } = require('./serve.js');
const T = handler._test;
const pwPath = process.env.PW_CORE || ['/opt/homebrew/lib/node_modules/playwright-core', '/opt/homebrew/lib/node_modules/openclaw/node_modules/playwright-core', 'playwright-core', 'playwright'].find(p => { try { require.resolve(p); return true; } catch (e) { return false; } });
const { chromium } = require(pwPath);
const base = path.join(os.homedir(), 'Library/Caches/ms-playwright');
let exe = process.env.PW_CHROME; if (!exe && fs.existsSync(base)) for (const d of fs.readdirSync(base)) for (const s of fs.readdirSync(path.join(base, d))) { const f = path.join(base, d, s, 'chrome-headless-shell'); if (fs.existsSync(f)) exe = f; }
const PORT = 4180, URL0 = 'http://localhost:' + PORT, OUT = path.join(__dirname, '..', 'docs', 'tv');
let pass = 0, fail = 0;
const ok = (c, name, extra) => { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✕ ' + name + (extra !== undefined ? ' → ' + JSON.stringify(extra) : '')); } };
const tok = role => T.sign({ id: 'owner', name: 'Test', role, exp: Date.now() + 3600e3 });
const api = (a, body, headers) => fetch(URL0 + '/api/ops?a=' + a, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(headers || { authorization: 'Bearer ' + tok('owner') }) }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());
const day = n => { const d = new Date(T.today() + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

(async () => {
  const srv = await start(PORT);
  // testdata: gekoppelde Google TV met gast, bestelling via tv en een lijst geïnstalleerde apps
  const p = await api('tv-pair-start', {}, {}); const TV = { 'x-tv': p.secret, 'x-tv-platform': 'android-tv', 'x-tv-version': '1.0.0' };
  await api('tv-pair', { room: 'sun', code: p.code }); await fetch(URL0 + '/api/ops?a=tv-state', { headers: TV });
  const reg = await api('g-register', { email: 'jason@example.test', password: 'geheim123', name: 'Jason Testgast' }, {});
  await api('g-reserve', { kind: 'room', room: 'sun', from: day(0), to: day(2), guests: 2, extras: { ontbijt: true } }, { authorization: 'Bearer ' + reg.token });
  await api('tv-order', { date: day(1), time: '08:30', where: 'kamer', items: [{ id: 'classic', qty: 2 }], extras: ['jus'] }, TV);
  await api('tv-apps-report', { apps: [{ pkg: 'be.vrt.vrtnu', label: 'VRT MAX', icon: png }, { pkg: 'be.streamz.app', label: 'Streamz', icon: png }, { pkg: 'com.netflix.ninja', label: 'Netflix', icon: png }] }, TV);

  const browser = await chromium.launch({ executablePath: exe });
  for (const [role, w, h] of [['owner', 1280, 900], ['keuken', 390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript(t => { try { localStorage.setItem('va_ops_t', t); } catch (e) {} }, tok(role));
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    const shot = async n => { await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
    await page.goto(URL0 + '/admin'); await page.waitForFunction(() => typeof S !== 'undefined' && S.user, null, { timeout: 10000 });
    console.log('Operations Center als ' + role);
    await page.evaluate(() => go('orders')); await page.waitForTimeout(300);
    ok(/via tv/.test(await page.textContent('#app')) && /Sunstone/.test(await page.textContent('#app')), 'Bestellingen: tv-bestelling in dezelfde lijst, gemarkeerd "via tv"');
    await shot('30-ops-bestellingen-' + role);
    if (role === 'keuken') { ok(await page.evaluate(() => !S.perms.includes('guests')), 'keuken heeft geen Smart TV-pagina'); await page.click('[data-st="bereiding"]'); await page.waitForTimeout(400); ok((await (await fetch(URL0 + '/api/ops?a=tv-state', { headers: TV })).json()).order.status === 'bereiding', 'statusknop in de keuken → tv ziet "bereiding"'); ok(errors.length === 0, 'geen JavaScript-fouten', errors); await ctx.close(); continue; }
    await page.evaluate(() => tvView()); await page.waitForSelector('.tvgrid');
    let tx = await page.textContent('#app');
    ok(/Online/.test(tx) && /Google TV · app 1\.0\.0/.test(tx) && /Gast: Jason/.test(tx) && /Nederlands/.test(tx) && /laatst gezien/.test(tx), 'Kamers: online-stip, laatst gezien, toesteltype, versie, gast en taal');
    await shot('31-ops-smart-tv-kamers');
    await page.evaluate(() => tvRoom('sun')); await page.waitForSelector('#tvRx'); await shot('32-ops-kamer-aanpassen');
    ok(await page.isVisible('#tvTs') && /Kamer resetten/.test(await page.textContent('#tvRx')), 'kamer: knoppen "Testbericht tonen" en "Kamer resetten"');
    await page.click('#tvTs'); await page.waitForTimeout(500);
    ok(!!(await (await fetch(URL0 + '/api/ops?a=tv-state', { headers: TV })).json()).msg, 'Testbericht tonen → bericht op de tv');
    page.on('dialog', d => d.accept());
    await page.evaluate(() => tvRoom('sun')); await page.click('#tvRx'); await page.waitForTimeout(500);
    ok((await (await fetch(URL0 + '/api/ops?a=tv-state', { headers: TV })).json()).reset === true, 'Kamer resetten → tv krijgt de reset-opdracht');
    await page.evaluate(() => { TVSEG = 'apps'; tvView(); }); await page.waitForSelector('#tvA .row');
    ok((await page.locator('#tvA .row').count()) === 5, 'Apps: 5 start-apps met schakelaar, volgorde, wijzig'); await shot('33-ops-apps');
    await page.click('text=App toevoegen'); await page.waitForTimeout(300); await shot('34-ops-app-toevoegen');
    tx = await page.textContent('#sheet'); ok(/VRT MAX/.test(tx) && /Streamz/.test(tx) && !/Netflix/.test(tx), 'App toevoegen: lijst van de tv, zonder apps die er al staan');
    await page.click('#sheet .row >> text=VRT MAX'); await page.waitForSelector('#taSv'); await shot('35-ops-app-bewerken');
    ok((await page.inputValue('#taT')) === 'be.vrt.vrtnu' && (await page.inputValue('#taN')) === 'VRT MAX', 'naam en pakket ingevuld vanuit de lijst');
    await page.click('#taSv'); await page.waitForFunction(() => document.querySelectorAll('#tvA .row').length === 6);
    for (let i = 5; i > 0; i--) { await page.evaluate(n => tvAppMove(n, -1), i); await page.waitForTimeout(250); }
    await page.locator('#tvA .row').nth(1).locator('.sw input').uncheck({ force: true }); await page.waitForTimeout(400);
    const st = await (await fetch(URL0 + '/api/ops?a=tv-state', { headers: TV })).json();
    ok(st.apps[0].name === 'VRT MAX' && !st.apps.some(a => a.id === 'netflix'), 'VRT MAX vooraan en Netflix uit: tv krijgt de nieuwe tegels', st.apps.map(a => a.name));
    await page.evaluate(() => { TVSEG = 'def'; tvView(); }); await page.waitForTimeout(300); await page.click('text=Standaardscherm aanpassen'); await page.waitForSelector('#tdWn');
    await page.fill('#tdWn', 'VillaAmano-Guest'); await page.fill('#tdWp', 'RestCreateBe'); await page.fill('#tdWa', '+32 470 12 34 56'); await shot('36-ops-standaardscherm');
    await page.click('#tdSv'); await page.waitForTimeout(500);
    ok((await (await fetch(URL0 + '/api/ops?a=tv-state', { headers: TV })).json()).info.wifiName === 'VillaAmano-Guest', 'Standaardscherm: wifi, WhatsApp, reviewlink, video en pincode opslaan');
    await page.evaluate(() => menusView()); await page.waitForSelector('details'); await page.locator('details summary').first().click();
    await page.fill('[data-tn="0"][data-l="en"]', 'Amano Classic (EN)'); await shot('37-ops-menu-vertalingen'); await page.click('#sv'); await page.waitForTimeout(500);
    ok((await (await fetch(URL0 + '/api/ops?a=tv-state', { headers: TV })).json()).menus[0].name_en === 'Amano Classic (EN)', "Menu's: vertalingen opslaan → tv");
    for (const v of ['today', 'calendar', 'more']) { await page.evaluate(x => go(x), v); await page.waitForTimeout(250); }
    ok(errors.length === 0, 'Vandaag, Kalender, Meer openen zonder JavaScript-fouten', errors);
    await ctx.close();
  }
  console.log(`\n${pass} geslaagd, ${fail} mislukt`);
  await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
