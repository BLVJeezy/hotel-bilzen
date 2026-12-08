# Villa Amano · beslissingen

## 2026-12-06 — Online betalen: eerst betalen, dan pas bevestigen
Why: reservaties werden bevestigd (en gemaild) voor de betaling binnen was.
Alternatives considered: bevestigen en achteraf betalen; enkel voorschot.
Outcome / was it right?: (later invullen)

## 2026-12-06 — Mollie-sleutel in Vercel env (MOLLIE_API_KEY), niet in de opslag
Why: sleutel nergens in code of database; overschrijft de instelling in het Operations Center.
Alternatives considered: sleutel invullen in Bedrijfsgegevens; Mollie Connect (OAuth).
Outcome / was it right?: (later invullen)

## 2026-12-06 — Factuur-PDF server-side met pdf-lib, eigen fonts in api/_assets
Why: factuur moet als bewijs bij de bevestigingsmail, in dezelfde stijl als /factuur.
Alternatives considered: headless Chrome in een function (te zwaar); link i.p.v. bijlage.
Outcome / was it right?: (later invullen)

## 2026-12-07 — Contactadres overal info@villa-amano.be
Why: villa-amano.com staat geblokkeerd (nameservers emailverification.info = registrant-e-mail niet bevestigd); mails naar .com komen niet aan.
Alternatives considered: wachten tot .com hersteld is.
Outcome / was it right?: (later invullen; .com terugzetten als hoofdadres kan na herstel)

## 2026-12-08 — Website-schakelaars in het Operations Center (prijzen verbergen, reserveren vergrendelen)
Why: klant wil tijdelijk geen prijzen op de site en geen online reservaties, behalve voor Solyn zelf.
Alternatives considered: prijzen hard uit de HTML halen (niet snel terug te zetten); hele boekingsmodule weghalen.
Outcome / was it right?: (later invullen) · uitzonderingen staan in Beheer → Website, niet in de code; e-mailadressen op die lijst kunnen niet met wachtwoord geregistreerd worden (enkel Google of bestaand account).

## 2026-12-08 — Vacaturepagina met verplicht cv en foto
Why: klant wil online sollicitaties; cv en foto zijn op hun vraag verplicht.
Alternatives considered: sollicitaties per mail; foto optioneel (minder risico op discriminatieklachten).
Outcome / was it right?: (later invullen) · bestanden privé in Vercel Blob (ops/jobs/), enkel zichtbaar voor eigenaar in het Operations Center; maximaal 1 jaar bewaren, verwijderen kan per sollicitatie.
