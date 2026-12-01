// Villa Amano TV · end-to-end in headless Chromium op 1920×1080 met screenshots.
// Vereist playwright. Draai: node tests/e2e.js  (start zelf de testserver op poort 8799)
const { spawn } = require('child_process');
const path = require('path'), fs = require('fs'), crypto = require('crypto');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/npm-tools/node_modules/playwright'); }
const PORT = 8799, B = 'http://localhost:' + PORT, OUT = path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const secret = crypto.createHash('sha256').update('va:local-dev').digest('hex');
const sign = p => { const b = Buffer.from(JSON.stringify(p)).toString('base64url'); return b + '.' + crypto.createHmac('sha256', secret).update(b).digest('base64url'); };
const OWNER = sign({ id: 'owner', name: 'Test', role: 'owner', exp: Date.now() + 3600e3 });
const staff = (a, body) => fetch(B + '/api/ops?a=' + a, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + OWNER }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());
const results = []; const ok = (n, c, x) => results.push([c ? '✓' : '✗', n + (c ? '' : ' — ' + (x || ''))]);
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, 'serve.js'), String(PORT)], { stdio: 'ignore' });
  await sleep(700);
  const browser = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  await ctx.route(/open-meteo/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ current: { temperature_2m: 6.4, weather_code: 3 } }) }));
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_|404|net::/.test(m.text())) errs.push(m.text()); });
  const shot = n => page.screenshot({ path: path.join(OUT, n + '.png') });
  const active = () => page.evaluate(() => document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.id : null);
  const key = async (k, n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press(k); await sleep(120); } };
  const focus = id => page.evaluate(id => { const e = document.querySelector('[data-id="' + id + '"]'); if (e) e.focus(); return !!e; }, id);

  // 1 · pairing
  const t0 = Date.now();
  await page.goto(B + '/cast?platform=web');
  await page.waitForSelector('#pairbox .code');
  const code = (await page.textContent('#pairbox .code')).trim();
  ok('1 · koppelcode zichtbaar in Villa Amano-stijl', /^\d{6}$/.test(code), code); await shot('01-pairing');

  // 2 · koppelen + 3 · gast
  await staff('demo-seed', {});
  const G = await staff('bootstrap'); const td = new Date(Date.now() + 3600e3).toISOString().slice(0, 10);
  const st = G.reservations.find(r => r.kind === 'room' && r.from < td && r.to >= td);
  await staff('tv-default', { wifiName: 'VillaAmano-Guest', wifiPass: 'restcreatebe', whatsapp: '+32470000000', review: 'https://g.page/r/villa-amano/review', pin: '1234' });
  const p0 = Date.now(); await staff('tv-pair', { room: st.room, code });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForSelector('.hello h1', { timeout: 16000 });
  ok('2 · na koppelen Home met kamernaam (≤ 15 s)', (Date.now() - p0) < 15000 && /Kamer \d\d · /.test(await page.textContent('.hello .caps')));
  const h1 = await page.textContent('.hello h1'); ok('3 · "Welkom, <voornaam>"', /^Welkom, \S+$/.test(h1), h1);
  await sleep(1500); await shot('02-home');

  // 4 · navigatie: alle tegels bereikbaar met pijltjes vanuit de startfocus
  async function graph() {
    const ids = await page.evaluate(() => [...document.querySelectorAll('#view .f')].filter(x => x.offsetParent).map(x => x.dataset.id));
    const start = await active(); const seen = new Set([start]); const q = [start];
    while (q.length) { const n = q.shift(); for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) { await focus(n); await page.keyboard.press(k); const a = await active(); if (a && !seen.has(a)) { seen.add(a); q.push(a); } } }
    return ids.filter(i => !seen.has(i));
  }
  const homeStart = await active();
  ok('4 · focus zichtbaar bij start (' + homeStart + ')', !!homeStart);
  const ring = await page.evaluate(() => { const a = document.activeElement, d = a.querySelector('.disc'); return getComputedStyle(d || a).boxShadow; });
  ok('4 · gouden focusring', /230, 184, 102/.test(ring), ring);
  const miss = await graph(); ok('4 · Home: elke tegel bereikbaar met pijltjes', !miss.length, miss.join(','));
  // ≤ 2 drukken: vanaf start één pijltje naar de rij + OK
  for (const [id, view] of [['big-villa', 'villa'], ['big-today', 'today'], ['big-contact', 'contact'], ['app-all', 'apps'], ['big-bf', 'bf']]) {
    await focus(id); await key('Enter'); await sleep(250);
    const hd = await page.$('.hd h2'); ok(`4 · ${view} opent met OK`, !!hd);
    await shot('03-' + view);
    if (view !== 'bf') { const m2 = await graph(); ok(`4 · ${view}: alles bereikbaar`, !m2.length, m2.join(',')); }
    await key('Escape'); ok(`4 · Terug → Home vanaf ${view}`, !!(await page.$('.hello h1')));
  }
  // Villa Amano: QR-paneel volgt de focus
  await focus('big-villa'); await key('Enter'); await sleep(200);
  ok('Villa Amano: Wi-Fi-QR zichtbaar', !!(await page.$('#side .qr svg')));
  await focus('well'); await sleep(150); ok('Villa Amano: wellness-QR bij focus', /portaal|boeken/i.test(await page.textContent('#side')));
  await shot('04-villa-wellness');
  // 13 · taal
  for (const [l, word] of [['fr', 'Bienvenue'], ['en', 'Welcome'], ['de', 'Willkommen']]) {
    await focus('lang-' + l); await key('Enter'); await sleep(200); await key('Escape'); await sleep(200);
    const tx = await page.textContent('#view'); ok(`13 · taal ${l.toUpperCase()}`, tx.includes(word) && !/Ontbijt bestellen|Vandaag & omgeving|Kijken/.test(tx), tx.slice(0, 80));
    if (l === 'en') await shot('05-home-en');
    await focus('big-villa'); await key('Enter'); await sleep(200);
  }
  await focus('lang-nl'); await key('Enter'); await key('Escape'); await sleep(200);

  // 5 · ontbijt bestellen met de afstandsbediening
  const tb = Date.now();
  await focus('big-bf'); await key('Enter'); await sleep(200);
  ok('5 · stap 1 focus op eerste menu', (await active()) === 'm-classic');
  await key('Enter', 2); await shot('06-bf-1');
  ok('5 · teller 2 op Amano Classic', (await page.textContent('[data-id="m-classic"] .q')).trim() === '2');
  await key('ArrowDown', 2); ok('5 · naar Verder met pijltje', (await active()) === 'next1', await active());
  await key('Enter'); await sleep(150); await shot('07-bf-2');
  await focus('next2'); await key('Enter'); await sleep(150);
  const tm = await page.$$eval('[data-act="bfdate"]', e => e.map(x => x.dataset.arg));
  await focus('bftime-08:30'); await key('Enter'); await shot('08-bf-3');
  await focus('next3'); await key('Enter'); await sleep(150); await shot('09-bf-4');
  const sumtx = await page.textContent('.sumv'); ok('5 · samenvatting € 0 — inbegrepen', /€ 0 — inbegrepen/.test(sumtx), sumtx);
  ok('5 · focus op Bestellen', (await active()) === 'order');
  await key('Enter'); await page.waitForSelector('.done .track', { timeout: 5000 });
  ok('5 · bestellen in < 30 s', Date.now() - tb < 30000, (Date.now() - tb) + ' ms');
  ok('5 · "Bestelling ontvangen ✓"', (await page.textContent('.done h2')).includes('Bestelling ontvangen'));
  await shot('10-bf-done');
  const O = await staff('orders'); const ord = O.orders.find(o => o.via === 'tv');
  ok('5 · bestelling in Bestellingen, "via tv", € 0', !!ord && ord.total === 0 && tm.includes(ord.date), JSON.stringify(ord && { d: ord.date, t: ord.total }));

  // 6 · status volgt
  const s0 = Date.now(); await staff('order-status', { id: ord.id, status: 'bereiding' });
  await page.waitForFunction(() => /In bereiding/.test((document.querySelector('.track .now') || {}).textContent || ''), null, { timeout: 7000 }).catch(() => {});
  const now = await page.textContent('.track .now'); ok('6 · tv volgt status binnen 5 s', /In bereiding/.test(now) && Date.now() - s0 < 6500, now + ' ' + (Date.now() - s0) + 'ms');
  await shot('11-bf-status');
  await key('Escape'); await sleep(300);
  ok('Home: status op de Ontbijt-tegel', /In bereiding/.test(await page.textContent('[data-id="big-bf"]')));

  // 8/9 · apps
  const A = await staff('tv-apps-get');
  await staff('tv-apps-order', { ids: ['spotify', ...A.apps.filter(x => x.id !== 'spotify').map(x => x.id)] });
  const nf = A.apps.find(x => x.id === 'netflix'); await staff('tv-apps-save', { app: { ...nf, active: false } });
  const a0 = Date.now(); await page.waitForFunction(() => { const f = document.querySelector('.row .app'); return f && f.dataset.id === 'app-spotify' && !document.querySelector('[data-id="app-netflix"]'); }, null, { timeout: 31000 }).catch(() => {});
  const firstApp = await page.$eval('.row .app', e => e.dataset.id);
  ok('8 · Spotify eerste tegel binnen 30 s', firstApp === 'app-spotify', firstApp + ' ' + (Date.now() - a0) + 'ms');
  ok('9 · Netflix weg binnen 30 s', !(await page.$('[data-id="app-netflix"]')));
  await staff('tv-apps-save', { app: { ...nf, active: true } });
  await shot('12-home-ordered');

  // testbericht + reset (gegidst, geen device owner in browser)
  await staff('tv-msg', { room: st.room, text: 'Testbericht van de receptie' });
  await staff('tv-reset', { room: st.room });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(1200);
  ok('Testbericht verschijnt', /Testbericht/.test(await page.textContent('#toast')));
  ok('12 · reset: personeelsknop op Home', !!(await page.$('[data-id="staff"]')));
  await focus('staff'); await key('Enter'); await sleep(150); await shot('13-pin');
  await page.keyboard.type('1234'); await page.waitForSelector('[data-id="rsdone"]', { timeout: 4000 }).catch(() => {});
  await shot('14-reset'); await focus('rsdone'); await key('Enter'); await sleep(500);
  const T = await staff('tv-get'); ok('12 · reset bevestigd en gelogd', !!T.rooms.find(r => r.room === st.room).lastReset);

  // 14 · offline
  await page.route('**/api/ops?a=tv-state*', r => r.abort());
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(800);
  ok('14 · "Geen verbinding" en laatste scherm blijft', (await page.isVisible('#off')) && !!(await page.$('.hello h1')));
  await shot('15-offline'); await page.unroute('**/api/ops?a=tv-state*');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(800);
  ok('14 · herstelt vanzelf', !(await page.isVisible('#off')));

  // vertrekdag
  await page.route('**/api/ops?a=tv-state*', async r => { const res = await r.fetch(); const j = await res.json(); if (j.stay) { j.stay.depart = true; j.stay.to = j.today; } r.fulfill({ response: res, json: j }); });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(900);
  { const hmNow = new Date().toLocaleTimeString('nl-BE', { timeZone: 'Europe/Brussels', hour: '2-digit', minute: '2-digit', hour12: false }); const h1t = await page.textContent('.hello h1');
  ok('Vertrekdag: "Bedankt, … Tot snel!" + review-QR (na 07:00)', hmNow < '07:00' ? /Welkom/.test(h1t) : (/Bedankt, .+ Tot snel!/.test(h1t) && !!(await page.$('.dep svg'))), h1t); }
  await shot('16-departure'); await page.unroute('**/api/ops?a=tv-state*');

  // 18 · snelheid: nieuwe pagina, Home klaar
  const p2 = await ctx.newPage(); const tl = Date.now();
  await p2.goto(B + '/cast?platform=web'); await p2.waitForSelector('.hello h1'); ok('18 · Home klaar < 3 s (lokaal)', Date.now() - tl < 3000, (Date.now() - tl) + ' ms');
  await p2.close();

  // 15 · inactief na 10 min (klok vooruit)
  const ic = await browser.newContext({ viewport: { width: 1920, height: 1080 } }); await ic.addInitScript(([k, v]) => localStorage.setItem(k, v), ['va_tv_s', await page.evaluate(() => localStorage.getItem('va_tv_s'))]); await ic.route(/open-meteo/, r => r.abort());
  const p3 = await ic.newPage(); await p3.clock.install(); await p3.goto(B + '/cast?platform=web'); await p3.waitForSelector('.hello h1');
  await p3.clock.fastForward('10:30'); await p3.waitForSelector('#idle', { timeout: 3000 }).catch(() => {});
  ok('15 · na 10 min sfeerfilm', !!(await p3.$('#idle video')));
  await p3.screenshot({ path: path.join(OUT, '17-idle.png') });
  await p3.keyboard.press('ArrowDown'); await sleep(200); ok('15 · toets → terug naar Home', !(await p3.$('#idle')) && !!(await p3.$('.hello h1')));
  await p3.close(); await ic.close();

  // 17 · touch op telefoon (portret)
  const ph = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ph.route(/open-meteo/, r => r.abort());
  const pp = await ph.newPage(); await pp.goto(B + '/cast?platform=ios'); await pp.waitForSelector('#pairbox .code');
  const c2 = (await pp.textContent('#pairbox .code')).trim(); const other = ['rose', 'clear', 'sun', 'moon', 'amethyst'].find(r => r !== st.room);
  await staff('tv-pair', { room: other, code: c2 }); await pp.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await pp.waitForSelector('.hello h1', { timeout: 8000 }); await pp.screenshot({ path: path.join(OUT, '18-phone-home.png'), fullPage: true });
  await pp.tap('[data-id="big-villa"]'); await sleep(300); ok('17 · touch: tik opent scherm', !!(await pp.$('.hd h2')));
  await pp.screenshot({ path: path.join(OUT, '19-phone-villa.png'), fullPage: true });
  await pp.tap('[data-id="back"]'); await sleep(200); ok('17 · touch: terugknop', !!(await pp.$('.hello h1')));
  await ph.close();

  // browser: app-tegel opent de app/website
  await page.evaluate(() => { window._o = []; window.open = u => { window._o.push(u); return {}; }; });
  await focus('app-youtube'); await key('Enter');
  const opened = await page.evaluate(() => window._o[0] || ('active=' + (document.activeElement && document.activeElement.dataset.id) + ' ovl=' + document.getElementById('ovl').innerHTML.length + ' idle=' + !!document.getElementById('idle') + ' toast=' + document.getElementById('toast').textContent));
  ok('Browser: tegel opent de app (weblink)', /youtube\.com/.test(opened || ''), opened);

  // Operations Center: Smart TV
  const op = await ctx.newPage(); op.on('pageerror', e => errs.push('ops: ' + e.message));
  await op.addInitScript(t => localStorage.setItem('va_ops_t', t), OWNER);
  await op.setViewportSize({ width: 1280, height: 900 });
  await op.goto(B + '/ops/'); await sleep(1500);
  await op.evaluate(() => tvView('kamers')); await sleep(800);
  ok('Ops · Smart TV → Kamers: status, toestel, taal', /Online|Offline/.test(await op.textContent('#app')) && /Browser|iPhone/.test(await op.textContent('#app')));
  await op.screenshot({ path: path.join(OUT, '20-ops-kamers.png'), fullPage: true });
  await op.evaluate(() => tvView('apps')); await sleep(800);
  ok('Ops · Apps-tab met lijst', (await op.$$('#app .sw')).length >= 5);
  await op.screenshot({ path: path.join(OUT, '21-ops-apps.png'), fullPage: true });
  await op.evaluate(() => tvAppAdd()); await sleep(300); await op.screenshot({ path: path.join(OUT, '22-ops-app-toevoegen.png') });
  await op.evaluate(() => closeSheet());
  await op.evaluate(() => tvView('scherm')); await sleep(800);
  ok('Ops · Standaardscherm met Wi-Fi/WhatsApp/review/pincode', !!(await op.$('#tdWn')) && !!(await op.$('#tdPin')));
  await op.screenshot({ path: path.join(OUT, '23-ops-scherm.png'), fullPage: true });
  await op.evaluate(() => { S.orders = S.orders || []; }); await op.evaluate(() => poll && poll()); await sleep(600);
  await op.evaluate(() => go('orders')); await sleep(600);
  ok('Ops · Bestellingen tonen "via tv"', /via tv/.test(await op.textContent('#app')));
  await op.screenshot({ path: path.join(OUT, '24-ops-bestellingen.png'), fullPage: true });
  await op.close();

  // /tv → /cast en geen JS-fouten
  const p4 = await ctx.newPage(); await p4.goto(B + '/tv/index.html'); await sleep(400); ok('/tv stuurt door naar /cast', p4.url().includes('/cast')); await p4.close();
  ok('Geen JavaScript-fouten', !errs.length, errs.slice(0, 3).join(' | '));

  await browser.close(); srv.kill();
  results.forEach(r => console.log(r[0], r[1]));
  const bad = results.filter(r => r[0] === '✗').length; console.log(`\n${results.length - bad}/${results.length} geslaagd · screenshots in tests/shots/`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
