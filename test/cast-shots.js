// Villa Amano TV · de web-app in een headless browser op 1920×1080, alleen met het toetsenbord (pijlen, Enter, Escape).
// Maakt een screenshot van elk scherm in docs/tv/. Draaien: node test/cast-shots.js
// Vereist playwright-core en een Chromium; paden via PW_CORE en PW_CHROME als ze elders staan.
const fs = require('fs'), path = require('path'), os = require('os');
const { start, handler } = require('./serve.js');
const T = handler._test;
const pwPath = process.env.PW_CORE || ['/opt/homebrew/lib/node_modules/playwright-core', '/opt/homebrew/lib/node_modules/openclaw/node_modules/playwright-core', 'playwright-core', 'playwright'].find(p => { try { require.resolve(p); return true; } catch (e) { return false; } });
const { chromium } = require(pwPath);
function findChrome() {
  if (process.env.PW_CHROME) return process.env.PW_CHROME;
  const base = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  for (const d of fs.existsSync(base) ? fs.readdirSync(base) : []) for (const s of fs.readdirSync(path.join(base, d))) { const f = path.join(base, d, s, 'chrome-headless-shell'); if (fs.existsSync(f)) return f; }
  return undefined;
}
const PORT = 4179, URL0 = 'http://localhost:' + PORT, OUT = path.join(__dirname, '..', 'docs', 'tv');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0; const notes = [];
const ok = (c, name, extra) => { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✕ ' + name + (extra !== undefined ? ' → ' + JSON.stringify(extra) : '')); } };
const OWN = { authorization: 'Bearer ' + T.sign({ id: 'owner', name: 'Test', role: 'owner', exp: Date.now() + 3600e3 }), 'content-type': 'application/json' };
const api = (a, body, headers) => fetch(URL0 + '/api/ops?a=' + a, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(headers || OWN) }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());
const day = n => { const d = new Date(T.today() + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const srv = await start(PORT);
  const browser = await chromium.launch({ executablePath: findChrome() });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const shot = async (name, p = page) => { await p.waitForTimeout(450); await p.screenshot({ path: path.join(OUT, name + '.png') }); };
  const fk = (p = page) => p.evaluate(() => { const a = document.activeElement; return a && a.classList.contains('f') ? a.getAttribute('data-k') : null; });
  const ring = (p = page) => p.evaluate(() => { const a = document.activeElement; if (!a || !a.classList.contains('f')) return false; const s = getComputedStyle(a).boxShadow; const r = a.getBoundingClientRect(); return /230, 184, 102/.test(s) && r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; });
  let presses = 0, lost = 0; const lostAt = [];
  const press = async (k, p = page) => { await p.keyboard.press(k); presses++; await p.waitForTimeout(190); if (!(await ring(p))) { lost++; lostAt.push(k + '@' + (await p.evaluate(() => (document.body.classList.contains('page') ? (document.querySelector('.pg h2') || {}).textContent : 'home') + '/' + (document.activeElement && (document.activeElement.getAttribute('data-k') || document.activeElement.tagName)) + '/' + (document.activeElement ? getComputedStyle(document.activeElement).boxShadow.slice(0, 30) : '')))); } };
  // loop met pijlen naar een tegel; geeft het aantal drukken terug
  const walk = async (key, dirs, max = 14) => { let n = 0; for (const d of dirs) { for (let i = 0; i < max && (await fk()) !== key; i++) { const before = await fk(); await press(d); n++; if ((await fk()) === before) break; } if ((await fk()) === key) return n; } return (await fk()) === key ? n : -1; };
  const text = (p = page) => p.evaluate(() => document.getElementById('view').innerText);
  const view = () => page.evaluate(() => document.body.classList.contains('page') ? (document.querySelector('.pg h2') || {}).textContent : 'home');

  console.log('1 · Nieuwe tv: koppelcode');
  await page.goto(URL0 + '/tv'); // oude adres stuurt door
  await page.waitForFunction(() => /^\d{6}$/.test(document.getElementById('code').textContent), null, { timeout: 8000 });
  ok(page.url().endsWith('/cast'), '/tv stuurt door naar /cast', page.url());
  const code = await page.textContent('#code');
  ok(await page.isVisible('#pair'), 'koppelscherm met code van 6 cijfers in Villa Amano-stijl');
  await shot('01-koppelen');

  console.log('2 · Koppelen → Home met kamernaam');
  let t0 = Date.now();
  await api('tv-pair', { room: 'sun', code });
  await page.waitForSelector('.home h1', { timeout: 15000 });
  ok(Date.now() - t0 < 15000 && /03 · Sunstone/i.test(await text()), `Home met "Kamer 03 · Sunstone" na ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  ok(/Welkom in Villa Amano/.test(await text()) && /beschikbaar tijdens je verblijf/.test(await text()), 'lege kamer: algemene welkom, Ontbijt-tegel uit');
  await shot('02-home-lege-kamer');

  console.log('3 · Reservatie voor Jason vandaag');
  const reg = await api('g-register', { email: 'jason@example.test', password: 'geheim123', name: 'Jason Testgast' }, {});
  const GU = { authorization: 'Bearer ' + reg.token };
  await api('tv-default', { wifiName: 'VillaAmano-Guest', wifiPass: 'RestCreateBe', whatsapp: '+32 470 12 34 56', review: 'https://www.villa-amano.be/reviews' });
  t0 = Date.now();
  const res = await api('g-reserve', { kind: 'room', room: 'sun', from: day(0), to: day(2), guests: 2, extras: { ontbijt: true } }, GU);
  await page.waitForFunction(() => /Welkom, Jason/.test(document.querySelector('.home h1').textContent), null, { timeout: 16000 });
  ok(true, `"Welkom, Jason" na ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  ok(!/Testgast/.test(await page.content()), 'alleen de voornaam op het scherm');
  const h1 = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('h1')).fontSize));
  const minFont = await page.evaluate(() => Math.min(...[...document.querySelectorAll('#view *')].filter(e => e.children.length === 0 && e.textContent.trim() && e.getClientRects().length).map(e => parseFloat(getComputedStyle(e).fontSize))));
  ok(h1 >= 110 && minFont >= 28, `welkomsttitel ${h1}px (≥ 110), kleinste tekst ${minFont}px (≥ 28)`);
  const safe = await page.evaluate(() => [...document.querySelectorAll('#view .f, #view h1, #view .logo, #view .clock')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 1920 * .05 - 1 && r.right <= 1920 * .95 + 1 && r.top >= 1080 * .05 - 1 && r.bottom <= 1080 * .95 + 1; }));
  ok(safe, 'alles binnen de veilige marge van 5%');
  ok(await page.evaluate(() => document.querySelectorAll('.home .row')[0].children.length <= 7), 'hoogstens 7 tegels per rij');
  await shot('03-home');

  console.log('4 · Alleen pijlen, OK en Back');
  ok(await ring(), 'startfocus zichtbaar op ' + (await fk()));
  const counts = {};
  for (const [key, title] of [['bf', 'Kies je ontbijt'], ['villa', 'Villa Amano'], ['today', 'Vandaag & omgeving'], ['contact', 'Contact'], ['all', 'Alle apps']]) {
    await page.evaluate(() => { const e = document.querySelector('[data-k^="a-"]'); if (e) e.focus(); }); // vanaf de eerste app-tegel
    const n = await walk(key, key === 'all' ? ['ArrowRight'] : ['ArrowDown', 'ArrowRight']);
    await press('Enter'); counts[key] = n + 1;
    ok(n >= 0 && (await view()) === title, `${title}: ${n} pijl(en) + OK vanaf de eerste app-tegel`, await view());
    await press('Escape');
    ok((await view()) === 'home' && (await fk()) === key, 'Back → Home, focus terug op dezelfde tegel');
  }
  await page.evaluate(() => { document.querySelector('[data-k="bf"]').focus(); });
  await press('ArrowUp'); await press('ArrowLeft'); await press('ArrowLeft'); await press('ArrowUp'); await press('ArrowDown'); await press('ArrowDown'); await press('ArrowDown');
  await press('Escape');
  ok((await view()) === 'home', 'Back op Home doet niets (gast blijft in de app)');

  console.log('5 · Ontbijt bestellen met de afstandsbediening');
  t0 = Date.now(); const p0 = presses;
  await walk('bf', ['ArrowDown', 'ArrowLeft']); await press('Enter');
  ok((await fk()) === 'm-classic', 'stap 1: focus op Amano Classic');
  await press('Enter'); await press('Enter');
  ok(/2× inbegrepen/.test(await text()), 'OK voegt er één toe; 2× toont "2× inbegrepen"');
  await shot('04-ontbijt-1-kies');
  ok((await walk('next', ['ArrowDown', 'ArrowRight'])) >= 0, 'naar "Verder" met pijlen'); await press('Enter');
  ok(/Extra's/.test(await view()), "stap 2: extra's"); await shot('05-ontbijt-2-extras');
  await walk('next', ['ArrowDown', 'ArrowRight']); await press('Enter');
  ok(/Wanneer en waar/.test(await view()) && (await fk()) === 't-510', 'stap 3: morgen, focus op 08:30');
  const slots = await page.evaluate(() => [...document.querySelectorAll('[data-act="time"]')].map(e => e.textContent));
  ok(slots.length === 13 && slots[0] === '07:30' && slots[12] === '10:30', 'tijdtegels per kwartier van 07:30 tot 10:30');
  await press('Enter'); await shot('06-ontbijt-3-wanneer');
  await walk('next', ['ArrowDown', 'ArrowRight']); await press('Enter');
  ok(/€0 — inbegrepen/.test(await text()) && (await fk()) === 'order', 'stap 4: totaal "€0 — inbegrepen", focus op Bestellen');
  await shot('07-ontbijt-4-bevestigen');
  await press('Enter');
  await page.waitForFunction(() => /Bestelling ontvangen/.test(document.getElementById('view').innerText), null, { timeout: 8000 });
  ok(true, `besteld in ${((Date.now() - t0) / 1000).toFixed(1)} s met ${presses - p0} drukken`);
  await shot('08-ontbijt-ontvangen');
  let orders = (await api('orders')).orders;
  const o = orders.find(x => x.via === 'tv');
  ok(o && o.date === day(1) && o.time === '08:30' && o.where === 'kamer' && o.items[0].qty === 2 && o.total === 0 && o.roomName === 'Sunstone', 'bestelling staat in het Operations Center, via tv, € 0', o);

  console.log('6 · Status volgt de keuken');
  t0 = Date.now(); await api('order-status', { id: o.id, status: 'bereiding' });
  await page.waitForFunction(() => { const c = document.querySelector('.track .cur'); return c && /In bereiding/.test(c.textContent); }, null, { timeout: 6000 });
  ok(Date.now() - t0 <= 5500, `"In bereiding" op de tv na ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await shot('09-ontbijt-status');
  await press('Escape');
  ok(/In bereiding · Morgen 08:30/.test(await text()), 'Home toont de status op de Ontbijt-tegel');
  await shot('10-home-met-status');

  console.log('Schermen');
  for (const [key, name] of [['villa', '12-villa-amano'], ['today', '13-vandaag-omgeving'], ['contact', '14-contact'], ['all', '11-alle-apps']]) {
    await page.evaluate(k => document.querySelector('[data-k="' + k + '"]').focus(), key); await press('Enter'); await shot(name);
    if (key === 'villa') ok(/VillaAmano-Guest/.test(await text()) && (await page.locator('#view svg.qr').count()) === 2 && /automatisch gewist/.test(await text()), 'Villa Amano: wifi + QR, portaal-QR, privacyzin');
    if (key === 'all') { await press('Enter'); ok(/op de tv in je kamer/.test(await page.textContent('#toast')), 'laptop: app-tegel toont een melding'); }
    await press('Escape');
  }

  console.log('13 · Talen');
  const NL = /\b(Welkom|Kijken|Ontbijt|Vandaag|omgeving|Kamer|Verder|Terug|inbegrepen|Wachtwoord|Netwerk|Parkeren|Noodgeval|Bestelling|Toevoegen|Tijdstip|Bevestigen|Taal|buurt|Bewolkt|Zonnig|Regen|uur|tot)\b/;
  for (const [l, word] of [['fr', 'Bienvenue, Jason'], ['en', 'Welcome, Jason'], ['de', 'Willkommen, Jason']]) {
    await page.evaluate(() => document.querySelector('[data-k="villa"]').focus()); await press('Enter');
    await walk('l-' + l, ['ArrowRight', 'ArrowLeft']); await press('Enter');
    let all = await text(); await shot('15-villa-' + l);
    await press('Escape'); all += await text();
    ok(new RegExp(word).test(all), `${l.toUpperCase()}: "${word}"`);
    await shot('16-home-' + l);
    await page.evaluate(() => document.querySelector('[data-k="bf"]').focus()); await press('Enter'); all += await text(); await press('Enter'); await press('Enter'); await shot('17-ontbijt-' + l);
    await walk('next', ['ArrowDown', 'ArrowRight']); await press('Enter'); all += await text(); await walk('next', ['ArrowDown', 'ArrowRight']); await press('Enter'); all += await text(); await walk('next', ['ArrowDown', 'ArrowRight']); await press('Enter'); all += await text();
    await press('Escape'); await press('Escape'); await press('Escape'); await press('Escape');
    for (const k of ['all', 'today', 'contact']) { await page.evaluate(k2 => document.querySelector('[data-k="' + k2 + '"]').focus(), k); await press('Enter'); all += await text(); await press('Escape'); }
    const left = all.split(/\n| · /).filter(x => NL.test(x) && !/Sunstone|Villa Amano|Pottery House|Kerst|Oudejaar|Sound|Raku/.test(x));
    ok(left.length === 0, `${l.toUpperCase()}: geen Nederlandse vaste tekst meer`, left.slice(0, 6));
  }
  await page.evaluate(() => document.querySelector('[data-k="villa"]').focus()); await press('Enter'); await walk('l-nl', ['ArrowLeft', 'ArrowRight']); await press('Enter'); await press('Escape');

  console.log('Testbericht en kamer resetten');
  await api('tv-room', { room: 'sun', test: true });
  await page.waitForSelector('#toast.on', { timeout: 16000 }); ok(/Testbericht/.test(await page.textContent('#toast')), 'testbericht verschijnt op de tv');
  await api('tv-reset', { room: 'sun' });
  await page.waitForSelector('[data-k="reset"]', { timeout: 16000 });
  await page.evaluate(() => document.querySelector('[data-k="reset"]').focus()); await press('Enter'); await shot('18-reset-pincode');
  for (const d of '1234') { await page.evaluate(n => document.querySelector('#ov [data-k="p' + n + '"]').focus(), d); await press('Enter'); }
  await page.waitForFunction(() => /Logins wissen/.test(document.getElementById('ov').innerText), null, { timeout: 5000 });
  ok(/Netflix/.test(await page.textContent('#ov')), 'na de pincode: begeleide reset met de lijst apps'); await shot('19-reset-begeleid');
  await press('Enter');
  await page.waitForFunction(() => !document.getElementById('ov').classList.contains('on'), null, { timeout: 5000 });
  const tg = await api('tv-get'); ok(!tg.rooms.find(r => r.room === 'sun').resetPending, 'reset bevestigd in het Operations Center');

  console.log('14 · Geen verbinding');
  await ctx.setOffline(true);
  await page.waitForSelector('#off.on', { timeout: 20000 });
  ok(/Geen verbinding/.test(await page.textContent('#off')) && /Welkom, Jason/.test(await text()), 'laatste scherm blijft, melding "Geen verbinding" rechtsonder');
  await shot('20-geen-verbinding');
  await ctx.setOffline(false); t0 = Date.now();
  await page.waitForSelector('#off:not(.on)', { timeout: 34000, state: 'attached' });
  ok(true, `herstelt vanzelf na ${((Date.now() - t0) / 1000).toFixed(0)} s (probeert elke 30 s)`);

  console.log('18 · Laadtijd en animaties');
  t0 = Date.now(); await page.reload(); await page.waitForSelector('.home h1'); const load = Date.now() - t0;
  ok(load < 3000, `Home klaar in ${load} ms na herladen (gekoppeld)`);
  const anim = await page.evaluate(() => [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch (e) { return []; } }).filter(r => r.style && r.style.transition).map(r => r.style.transition).filter(t => !/^(none|.*(opacity|transform|box-shadow).*)$/.test(t)));
  ok(anim.length === 0, 'animaties alleen op opacity, transform en de focusring', anim);

  console.log('15 · Rust na 10 minuten (hier versneld met ?idle=4)');
  await page.goto(URL0 + '/cast?idle=4'); await page.waitForSelector('.home h1');
  await page.waitForSelector('#idle.on', { timeout: 15000 });
  ok(await page.evaluate(() => /film-1080\.mp4$/.test(document.querySelector('#idle video').src)), 'sfeerfilm film-1080.mp4 met logo start'); await shot('21-rust');
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300);
  ok(!(await page.evaluate(() => document.getElementById('idle').classList.contains('on'))) && (await view()) === 'home' && (await ring()), 'een toets brengt je terug naar Home, focus zichtbaar');

  console.log('Vertrekdag');
  const dep = await ctx.newPage();
  await dep.clock.install({ time: new Date(day(2) + 'T08:30:00+01:00') });
  await dep.goto(URL0 + '/cast'); await dep.waitForSelector('.home h1');
  ok(/Bedankt, Jason\. Tot snel!/.test(await dep.textContent('.home h1')) && (await dep.locator('.rev svg.qr').count()) === 1, 'na 07:00 op de vertrekdag: "Bedankt, Jason. Tot snel!" + review-QR');
  await shot('22-vertrekdag', dep); await dep.close();

  console.log('17 · Telefoon (aanraken)');
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  const m = await mctx.newPage(); await m.goto(URL0 + '/cast');
  await m.waitForFunction(() => /^\d{6}$/.test(document.getElementById('code').textContent)); await shot('23-telefoon-koppelen', m);
  await api('tv-pair', { room: 'moon', code: await m.textContent('#code') });
  await m.waitForSelector('.home h1', { timeout: 15000 }); await shot('24-telefoon-home', m);
  ok(/04 · Moonstone/i.test(await m.evaluate(() => document.getElementById('view').innerText)), 'telefoon gekoppeld aan Moonstone');
  await m.tap('[data-k="villa"]'); await m.waitForSelector('.pg'); await shot('25-telefoon-villa', m);
  ok(await m.evaluate(() => document.querySelector('link[rel=manifest]').href.endsWith('/cast/manifest.webmanifest')), 'web-manifest aanwezig ("Zet op beginscherm")');
  ok((await api('tv-get')).rooms.find(r => r.room === 'moon').platform === 'ios', 'Operations Center ziet toesteltype ios');
  await m.tap('[data-k="back"]'); await m.waitForSelector('.home'); ok(true, 'tikken werkt: Villa Amano open en terug');
  await mctx.close();

  ok(lost === 0, `focus altijd zichtbaar: ${presses} toetsdrukken, ${lost} keer kwijt`, lostAt);
  ok(errors.length === 0, 'geen JavaScript-fouten', errors);
  console.log('   drukken vanaf de eerste app-tegel: ' + JSON.stringify(counts));
  console.log(`\n${pass} geslaagd, ${fail} mislukt · screenshots in docs/tv/`);
  await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
