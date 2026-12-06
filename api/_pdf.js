// Villa Amano · factuur als PDF, zelfde opmaak als /factuur (Jost + Cormorant Garamond, logo, BETAALD-stempel)
const fs = require('fs'), path = require('path');
const { PDFDocument, rgb, degrees } = require('pdf-lib');
const fontkit = require('@pdf-lib/fontkit');

const A = f => fs.readFileSync(path.join(__dirname, '_assets', f));
let ASSETS = null;
const assets = () => ASSETS || (ASSETS = { light: A('Jost_300Light.ttf'), reg: A('Jost_400Regular.ttf'), med: A('Jost_500Medium.ttf'), serif: A('Cormorant.ttf'), logo: A('logo.png') });

const eur = n => '€ ' + (+n || 0).toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const dnl = s => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const hex = h => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const INK = hex('#1d1611'), MUT = hex('#7d6f60'), LINE = hex('#e6ddcf'), LINE2 = hex('#f1ebe1'), GOLD = hex('#b98a3e'), GREEN = hex('#4c8a5a'), PAPER = hex('#fffdf9');

async function invoicePdf({ biz: B, guest: g, r, T, no, date }) {
  const X = assets();
  const doc = await PDFDocument.create(); doc.registerFontkit(fontkit);
  doc.setTitle('Factuur ' + no + ' · Villa Amano'); doc.setAuthor(B.company || 'Villa Amano');
  const F = { l: await doc.embedFont(X.light, { subset: false }), r: await doc.embedFont(X.reg, { subset: false }), m: await doc.embedFont(X.med, { subset: false }), s: await doc.embedFont(X.serif, { subset: false }) };
  const logo = await doc.embedPng(X.logo);
  const W = 595.28, H = 841.89, page = doc.addPage([W, H]);
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: PAPER });
  const L = 52, R = W - 52;
  const tx = (s, x, y, o = {}) => { const font = F[o.f || 'l'], size = o.s || 10, str = String(s == null ? '' : s); let x0 = x; if (o.sp) { // letterspacing (kapitalen)
      const w = [...str].reduce((a, c) => a + font.widthOfTextAtSize(c, size) + o.sp, -o.sp); if (o.r) x0 = x - w; for (const c of str) { page.drawText(c, { x: x0, y, size, font, color: o.c || INK }); x0 += font.widthOfTextAtSize(c, size) + o.sp; } return w; }
    const w = font.widthOfTextAtSize(str, size); page.drawText(str, { x: o.r ? x - w : x, y, size, font, color: o.c || INK }); return w; };
  const wrap = (s, max, size, font) => { const out = []; let cur = ''; for (const w of String(s).split(' ')) { const n = cur ? cur + ' ' + w : w; if (font.widthOfTextAtSize(n, size) > max && cur) { out.push(cur); cur = w; } else cur = n; } if (cur) out.push(cur); return out; };
  const hr = (y, c = LINE, x0 = L, x1 = R, t = 0.75) => page.drawLine({ start: { x: x0, y }, end: { x: x1, y }, thickness: t, color: c });

  // kop
  let y = H - 56;
  const lh = 52, lw = logo.width * lh / logo.height; page.drawImage(logo, { x: L, y: y - lh + 6, width: lw, height: lh });
  tx('Factuur', R, y - 18, { f: 's', s: 28, r: true });
  const meta = [['Nummer', no], ['Datum', dnl(date)], ['Reservatie', r.id]]; let my = y - 40;
  for (const [k, v] of meta) { const w = tx(v, R, my, { f: 'r', s: 9.5, r: true }); tx(k + ' ', R - w, my, { s: 9.5, c: GOLD, r: true }); my -= 14; }
  y = my - 14; hr(y);

  // van / aan
  y -= 28; const C2 = L + (R - L) / 2 + 10;
  tx('VAN', L, y, { f: 'm', s: 8, c: GOLD, sp: 1.3 }); tx('AAN', C2, y, { f: 'm', s: 8, c: GOLD, sp: 1.3 });
  const bill = r.bill || {}, gc = bill.company || g.company || '', gv = bill.vat || g.vatNo || '';
  const van = [[B.legal || B.company, 'm'], [B.address], B.vat ? ['Btw ' + B.vat] : null, B.iban ? ['IBAN ' + B.iban] : null, [B.email]].filter(Boolean);
  const aan = [[gc || g.name || r.guestName, 'm'], gc ? ['t.a.v. ' + (g.name || r.guestName)] : null, gv ? ['Btw ' + gv] : null, bill.address ? [bill.address] : null, g.email ? [g.email] : null, g.phone ? [g.phone] : null].filter(Boolean);
  y -= 16; for (let i = 0; i < Math.max(van.length, aan.length); i++) { if (van[i]) tx(van[i][0], L, y, { f: van[i][1] || 'l', s: 9.8 }); if (aan[i]) tx(aan[i][0], C2, y, { f: aan[i][1] || 'l', s: 9.8 }); y -= 14; }

  // tabel
  y -= 18; const cQ = R - 190, cP = R - 120, cV = R - 72, cT = R - 4;
  tx('OMSCHRIJVING', L + 4, y, { f: 'm', s: 7.8, c: MUT, sp: 1 }); tx('AANTAL', cQ, y, { f: 'm', s: 7.8, c: MUT, sp: 1, r: true }); tx('PRIJS', cP, y, { f: 'm', s: 7.8, c: MUT, sp: 1, r: true }); tx('BTW', cV, y, { f: 'm', s: 7.8, c: MUT, sp: 1, r: true }); tx('TOTAAL', cT, y, { f: 'm', s: 7.8, c: MUT, sp: 1, r: true });
  y -= 9; hr(y); y -= 19;
  for (const l of T.lines) {
    const rows = wrap(String(l.label).replace(/→/g, '–'), cQ - L - 60, 9.8, F.l);
    rows.forEach((s, i) => tx(s, L + 4, y - i * 13, { s: 9.8 }));
    tx(String(l.qty), cQ, y, { s: 9.8, r: true }); tx(eur(l.unit), cP, y, { s: 9.8, r: true }); tx(l.vat == null ? '–' : l.vat + '%', cV, y, { s: 9.8, r: true }); tx(eur(l.total), cT, y, { s: 9.8, r: true });
    y -= 13 * (rows.length - 1) + 12; hr(y, LINE2); y -= 19;
  }

  // totalen
  const tL = R - 245; y -= 4;
  const row = (k, v, o = {}) => { tx(k, tL, y, { s: o.s || 10, c: o.c, f: o.f }); tx(v, R, y, { s: o.s || 10, c: o.c, f: o.f, r: true }); y -= o.h || 19; };
  row('Totaal excl. btw', eur(T.total - T.vatTotal));
  Object.entries(T.vat).forEach(([k, v]) => row('Btw ' + k + '%', eur(v)));
  y += 6; hr(y, INK, tL, R, 0.9); y -= 22;
  row('Totaal', eur(T.total), { f: 's', s: 17, h: 24 });
  if (T.paid) row('Reeds betaald', '− ' + eur(T.paid));
  row(T.due > 0.005 ? 'Nog te betalen' : 'Volledig betaald', eur(T.due), { c: T.due > 0.005 ? GOLD : INK });

  // BETAALD-stempel
  if (T.due <= 0.005 && T.total > 0) {
    const sw = 92, sh = 26, sx = R - sw - 4, sy = y - 16;
    page.drawRectangle({ x: sx, y: sy, width: sw, height: sh, borderColor: GREEN, borderWidth: 1.6, rotate: degrees(4), opacity: 0, borderOpacity: 1 });
    const label = 'BETAALD', size = 11, sp = 1.6, w = [...label].reduce((a, c) => a + F.m.widthOfTextAtSize(c, size) + sp, -sp);
    let cx = sx + (sw - w) / 2, cy = sy + 8.5; const ang = 4 * Math.PI / 180;
    for (const c of label) { const dx = cx - sx, dy = cy - sy; page.drawText(c, { x: sx + dx * Math.cos(ang) - dy * Math.sin(ang), y: sy + dx * Math.sin(ang) + dy * Math.cos(ang), size, font: F.m, color: GREEN, rotate: degrees(4) }); cx += F.m.widthOfTextAtSize(c, size) + sp; }
    y = sy - 16;
  }

  // betalingen
  const pays = (r.payments || []).filter(p => p.status === 'paid');
  if (pays.length) { y -= 6; const s = 'Betalingen: ' + pays.map(p => `${eur(p.amount)} op ${dnl(new Date(p.t).toISOString().slice(0, 10))} (${p.method || 'online'}${p.test ? ', test' : ''})`).join(' · ');
    wrap(s, R - L, 9, F.l).forEach(t => { tx(t, L, y, { s: 9, c: MUT }); y -= 12; }); }

  // voet
  let fy = Math.min(y - 24, 120); hr(fy); fy -= 18;
  const foot = 'Prijzen inclusief btw. ' + (r.kind === 'room' ? `Verblijf ${dnl(r.from)} – ${dnl(r.to)}, ${r.guests} gast${r.guests > 1 ? 'en' : ''}. ` : r.date ? `${dnl(r.date)}${r.time ? ' om ' + r.time : ''}, ${r.guests} pers. ` : '') + (T.due > 0.005 && B.iban ? `Gelieve het openstaande bedrag over te schrijven op ${B.iban} met vermelding ${no}.` : '');
  wrap(foot, R - L, 8.8, F.l).forEach(t => { tx(t, L, fy, { s: 8.8, c: MUT }); fy -= 12; });
  tx([B.legal || B.company, B.address, B.vat ? 'Btw ' + B.vat : ''].filter(Boolean).join(' · '), L, fy, { s: 8.8, c: MUT });
  return Buffer.from(await doc.save());
}
module.exports = { invoicePdf };
