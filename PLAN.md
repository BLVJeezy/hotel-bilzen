# Villa Amano TV · plan (versie 2, branch `claude/villa-amano-tv-v2`)

## Bestanden
| Pad | Wijziging |
|---|---|
| `api/ops.js` | `placeOrder()` gedeeld door `order` (portaal) en `tv-order`; `tv-state` uitgebreid; nieuwe acties hieronder; stores `tvapps`, `tvicons`, `tvinstalled` |
| `api/_mail.js` | `orderStaff()` (melding zonder gastmail), "via tv" in het onderwerp |
| `cast/index.html`, `app.js`, `app.css`, `i18n.js`, `sw.js`, `manifest.webmanifest`, `version.json`, iconen | Web-app |
| `tv/index.html` | Doorverwijzing naar `/cast` (zelfde localStorage-sleutel `va_tv_s`, gekoppelde tv's blijven gekoppeld) |
| `vercel.json` | Rewrite `/cast`, redirect `/tv` → `/cast`, noindex + no-cache op `/cast/*`, APK-headers |
| `ops/index.html` | Smart TV met tabs Kamers / Apps / Standaardscherm, reset, testbericht, sfeergeluid, "via tv", menuvertalingen |
| `native/android/` | Kotlin-project + `setup-tv.sh` |
| `native/appletv/` | SwiftUI tvOS 17 + XcodeGen `project.yml` |
| `tests/` | `tv-api.test.js` (API, in-memory), `e2e.js` (headless Chromium 1920×1080), `serve.js` (lokale server) |

## API (`/api/ops?a=…`)
TV (header `x-tv`, `x-tv-platform`, `x-tv-version`): `tv-pair-start`, `tv-state`, `tv-order`, `tv-lang`, `tv-pin`, `tv-apps-report`, `tv-reset-done`.
Publiek: `tv-icon&h=…` (app-iconen, lang gecachet).
Operations Center: `tv-get`, `tv-pair`, `tv-unpair`, `tv-room`, `tv-default` (+ wifi, whatsapp, review, video, pin), `tv-reset`, `tv-msg`, `tv-sound`, `tv-apps-get`, `tv-apps-save`, `tv-apps-delete`, `tv-apps-order`.

## Afwijkingen van de spec (bewust)
- Bestelstatussen: de bestaande `nieuw → bereiding → geleverd` (de spec zegt "gebruik de statussen die ops al heeft"); "onderweg" bestaat daar niet.
- Geïnstalleerde apps en iconen staan in aparte stores (`tvinstalled`, `tvicons`) i.p.v. in `tvapps`, zodat `tv-state` licht blijft.
- `tv-state` zonder `x-tv-platform` geeft het oude, korte antwoord (voor oude `/tv`-tabs).
- Geen gouden "A"-bestand in de repo: iconen gebruiken het bestaande zon-logo (`logo-square.png`, `logo_full.png`).
- App-logo's: geen nagemaakte merklogo's. Een tegel toont het échte icoon dat de Google TV van de geïnstalleerde app doorgeeft (zelfde pakketnaam), of een eigen upload; anders een gekleurde tegel met de naam.
