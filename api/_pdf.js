// Villa Amano · factuur als PDF (pdf-lib, standaardfont, geen externe bestanden)
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

const eur = n => '€ ' + (Math.round((+n || 0) * 100) / 100).toFixed(2).replace('.', ',');
const nice = d => { if (!d) return ''; const [y, m, dd] = d.split('-'); return `${dd}/${m}/${y}`; };
// WinAnsi kan geen alle tekens aan: vervang wat Helvetica niet kent
const safe = s => String(s == null ? '' : s).replace(/[→]/g, '-').replace(/[·]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7E -ÿ€]/g, '');

async function invoicePdf({ biz: B, guest: g, r, T, no, date }) {
  const doc = await PDFDocument.create();
  doc.setTitle('Factuur ' + no); doc.setAuthor(B.company || 'Villa Amano');
  const page = doc.addPage([595.28, 841.89]);
  const f = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.16, 0.13, 0.11), mut = rgb(0.45, 0.4, 0.34), gold = rgb(0.69, 0.55, 0.33), green = rgb(0.18, 0.5, 0.27);
  const L = 50, R = 545;
  const t = (s, x, y, o = {}) => { const font = o.b ? fb : f, size = o.s || 10, str = safe(s); const w = font.widthOfTextAtSize(str, size); page.drawText(str, { x: o.r ? x - w : x, y, size, font, color: o.c || ink }); return w; };
  const wrap = (s, max, size, font) => { const out = []; let cur = ''; for (const w of safe(s).split(' ')) { const n = cur ? cur + ' ' + w : w; if (font.widthOfTextAtSize(n, size) > max && cur) { out.push(cur); cur = w; } else cur = n; } if (cur) out.push(cur); return out; };

  let y = 790;
  t('VILLA AMANO', L, y, { b: true, s: 20, c: gold });
  t('FACTUUR', R, y, { b: true, s: 16, r: true });
  y -= 18; t('Boutique hotel · Bilzen', L, y, { s: 9, c: mut });
  t('Nr. ' + no, R, y, { s: 10, r: true });
  y -= 14; t('Datum: ' + nice(date), R, y, { s: 10, r: true });

  y -= 36;
  const left = [B.legal || B.company, B.address, B.vat ? 'Btw ' + B.vat : '', B.email, B.iban ? 'IBAN ' + B.iban : ''].filter(Boolean);
  const bill = r.bill || {};
  const right = [bill.company || g.company || '', g.name || r.guestName, bill.address || '', bill.vat || g.vatNo ? 'Btw ' + (bill.vat || g.vatNo) : '', g.email || ''].filter(Boolean);
  t('Van', L, y, { s: 8, c: mut }); t('Aan', 320, y, { s: 8, c: mut }); y -= 14;
  for (let i = 0; i < Math.max(left.length, right.length); i++) { if (left[i]) t(left[i], L, y, { s: 10, b: i === 0 }); if (right[i]) t(right[i], 320, y, { s: 10, b: i === 0 }); y -= 13; }

  y -= 16;
  t('Reservatie ' + r.id, L, y, { s: 9, c: mut }); y -= 18;
  page.drawRectangle({ x: L, y: y - 6, width: R - L, height: 20, color: rgb(0.96, 0.93, 0.88) });
  t('Omschrijving', L + 6, y, { b: true, s: 9 }); t('Aantal', 360, y, { b: true, s: 9, r: true }); t('Prijs', 420, y, { b: true, s: 9, r: true }); t('Btw', 465, y, { b: true, s: 9, r: true }); t('Totaal', R - 6, y, { b: true, s: 9, r: true });
  y -= 24;
  for (const l of T.lines) {
    const rows = wrap(l.label, 270, 10, f);
    t(String(l.qty), 360, y, { r: true }); t(eur(l.unit), 420, y, { r: true }); t(l.vat == null ? '-' : l.vat + '%', 465, y, { r: true }); t(eur(l.total), R - 6, y, { r: true });
    rows.forEach((s, i) => { t(s, L + 6, y - i * 12); }); y -= 12 * rows.length + 8;
    page.drawLine({ start: { x: L, y: y + 4 }, end: { x: R, y: y + 4 }, thickness: 0.5, color: rgb(0.88, 0.84, 0.78) });
  }

  y -= 10;
  const sumRow = (k, v, o = {}) => { t(k, 420, y, { r: true, s: o.s || 10, b: o.b, c: o.c }); t(v, R - 6, y, { r: true, s: o.s || 10, b: o.b, c: o.c }); y -= o.s ? o.s + 6 : 15; };
  Object.entries(T.vat).forEach(([k, v]) => sumRow('waarvan btw ' + k + '%', eur(v), { c: mut }));
  sumRow('Totaal incl. btw', eur(T.total), { b: true, s: 12 });
  sumRow('Betaald', eur(T.paid), { c: green });
  sumRow('Openstaand', eur(T.due), { b: true });

  if (T.due <= 0.005) {
    y -= 10;
    page.drawRectangle({ x: L, y: y - 8, width: R - L, height: 26, color: rgb(0.9, 0.96, 0.91) });
    const pays = (r.payments || []).filter(p => p.status === 'paid');
    const via = pays.length ? pays.map(p => (p.method || 'online') + ' op ' + nice(new Date(p.t).toISOString().slice(0, 10))).join(', ') : '';
    t('BETAALD' + (via ? ' - ' + via : ''), L + 10, y, { b: true, s: 10, c: green });
    if (pays.some(p => p.test)) t('TESTBETALING - geen echt geld', R - 10, y, { s: 8, c: mut, r: true });
  }

  t('Bedankt voor je reservatie bij Villa Amano. Vragen over deze factuur? Mail ' + (B.email || 'info@villa-amano.com') + '.', L, 60, { s: 8, c: mut });
  t([B.company, B.address, B.vat ? 'Btw ' + B.vat : ''].filter(Boolean).join(' - '), L, 46, { s: 8, c: mut });
  return Buffer.from(await doc.save());
}
module.exports = { invoicePdf };
