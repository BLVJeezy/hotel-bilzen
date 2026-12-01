# Villa Amano TV · oplevering (versie 2)

## Stand van zaken (1 dec 2026, 23:40)
- **Live** op `main` → www.villa-amano.be. Kijken zonder code: **www.villa-amano.be/cast/?demo**. Echte tv's: `/cast` (koppelcode).
- **Android-app** wordt op GitHub gebouwd en ondertekend (Actions → "TV-app (APK)"), staat op `/cast/app.apk`; tv's updaten zichzelf. Sleutel: `~/Villa-Amano-sleutel` op de Mac van Jason.
- **Vercel Blob** zat aan de Hobby-limiet (403 sinds 1 dec 16:14); project staat nu op **Pro**. `tv-state` gebruikt een korte cache per serverinstantie om leesacties laag te houden.
- **App-logo's**: aangeleverd door Villa Amano in `cast/icons/` (netflix, youtube, disney, prime, spotify), als cirkels; andere apps tonen het icoon dat de tv doorgeeft.
- **Nog te doen op locatie**: Google TV Streamer instellen met `native/android/setup-tv.sh`, Standaardscherm invullen (Wi-Fi, WhatsApp, review, pincode), apparaattests B–E hieronder.

Branch: `claude/villa-amano-tv-v2` (bovenop `main` van BLVJeezy/hotel-bilzen). Plan en bewuste afwijkingen: `PLAN.md`.

## Testresultaten (automatisch)

- `node tests/tv-api.test.js` → **24/24 geslaagd** (koppelen, welkom met voornaam, apps per platform, bestellen via tv, vervangen van een open bestelling, status volgt, buiten verblijf/lege kamer geweigerd, apps volgorde/aan-uit, geïnstalleerde apps + echte iconen, reset, taal, Wi-Fi/WhatsApp/review/pincode, testbericht, beveiliging, oude `/tv` en portaal blijven werken)
- `node tests/e2e.js` → **55/55 geslaagd** in headless Chromium op 1920×1080, alleen met pijltjes/OK/Terug. Screenshots in `tests/shots/` (pairing, Home, alle schermen, 4 bestelstappen, status, Engels, offline, vertrekdag, idle, telefoon, Operations Center)

| # | Acceptatietest | Resultaat |
|---|---|---|
| 1 | Koppelcode in Villa Amano-stijl | ✓ browser |
| 2 | Koppelen → Home met kamernaam ≤ 15 s | ✓ browser |
| 3 | "Welkom, Jason" ≤ 15 s | ✓ browser + API |
| 4 | Alleen pijltjes/OK/Terug, focus zichtbaar, ≤ 2 drukken, Terug → Home | ✓ alle tegels bereikbaar (grafiektest) |
| 5 | Amano Classic × 2 morgen 08:30, "via tv", € 0 | ✓ (mail: zie apparaattest A) |
| 6 | Status volgt ≤ 5 s | ✓ |
| 7 | Buiten verblijf / lege kamer | ✓ API |
| 8 | Spotify eerst ≤ 30 s | ✓ |
| 9 | Netflix uit ≤ 30 s | ✓ |
| 10 | Opent zelf na aan/uit | ⧗ toestel (B) |
| 11 | Apps openen / Play Store | ⧗ toestel (B) |
| 12 | Kamer resetten | ✓ begeleid in browser; automatisch ⧗ toestel (B) |
| 13 | FR/EN/DE | ✓ geen Nederlands over behalve namen |
| 14 | Netwerk weg | ✓ "Geen verbinding", herstelt vanzelf |
| 15 | 10 min → sfeerfilm, toets → Home | ✓ |
| 16 | Apple TV | ⧗ Mac + Apple TV (C) |
| 17 | iPhone, touch | ✓ portret 390 px; ⧗ echte iPhone (D) |
| 18 | Home < 3 s | ✓ lokaal; ⧗ op Wi-Fi (E) |
| 19 | Site, portaal, Operations Center | ✓ portaal-bestelling via gedeelde `placeOrder`; oude `/tv`-API ongewijzigd |

## Niet hier te doen

- **APK bouwen:** gebeurt op GitHub (`.github/workflows/tv-apk.yml`) zodra de branch gepusht is en `native/android/maak-sleutel.sh` één keer gedraaid heeft. De Kotlin-code is hier niet gecompileerd (Android-tools niet bereikbaar): de eerste GitHub-run is ook de eerste compilatie.
- **Apple TV:** bouwen vraagt een Mac met Xcode: `native/appletv/README.md`.

## Apparaattests voor Jason

**A · Mail en live opslag (na deploy van de branch)**
1. Zet in Operations Center → Meer → Smart TV → Standaardscherm: Wi-Fi, WhatsApp, reviewlink, pincode. Opslaan.
2. Open `https://<preview>/cast` op een laptop, koppel de code aan een kamer met een gast vandaag.
3. Bestel met de pijltjes een ontbijt. Controleer: Bestellingen toont "via tv", staff-mail "Ontbijt VA-… via tv" komt binnen.

**B · Google TV Streamer**
1. Draai `bash native/android/maak-sleutel.sh`, push de branch en wacht tot Actions → "TV-app (APK)" groen is.
2. Nieuwe Streamer: reset, wifi, **niet** inloggen met Google, ontwikkelaarsopties + netwerk-debugging aan.
3. Op je laptop: `cd native/android && ./setup-tv.sh <ip-van-de-tv>` (antwoord "j" op de launcher-vraag alleen op deze eerste testtv).
4. Log in met het gedeelde Villa Amano Google-account, installeer Netflix, YouTube, Disney+, Prime Video, Spotify. Slaapstand 4 u, HDMI-CEC aan.
5. Koppel de code. Controleer: welkom met voornaam, apps openen (Netflix, YouTube, Disney+, Prime Video), een niet-geïnstalleerde app opent de Play Store.
6. Operations Center → Smart TV → Apps → App toevoegen: de lijst toont de apps van de tv met hun echte icoon. Voeg VRT MAX toe; tegel staat er binnen 30 s.
7. Zet de tv uit en aan met de afstandsbediening: Villa Amano opent vanzelf. Druk Home: terug in Villa Amano.
8. Log in op Netflix, druk in het Operations Center op "Kamer resetten": Netflix vraagt daarna opnieuw om in te loggen; logboek toont "app-logins gewist".
9. Trek de netwerkkabel / zet wifi uit: "Geen verbinding" rechtsonder, herstelt vanzelf.
10. Controleer de pakketnamen: `adb shell pm list packages | grep -E "netflix|youtube|disney|amazon|spotify"`.

**C · Apple TV 4K** – `xcodegen generate`, Run op het toestel, koppel, bestel een ontbijt, druk een app-tegel (instructiekaart tenzij URL-schema ingevuld).

**D · iPhone/iPad** – Safari → `/cast` → Deel → Zet op beginscherm → open → koppel aan een testkamer → tik door alle schermen.

**E · Snelheid** – op een kamer-tv: Home moet binnen 3 s staan na het openen; animaties vloeiend.

## Open punten voor Jason
- Wi-Fi-naam en -wachtwoord, WhatsApp-nummer, Google-reviewlink, pincode personeel (allemaal in het Operations Center).
- Google TV Streamer voor de test, gedeeld Villa Amano Google-account.
- Apple Developer-account + Apple TV 4K (alleen voor Apple TV).
- Optioneel: FR/EN/DE-namen voor de menu's (Ontbijtmenu's → "Vertalingen voor de tv"). De standaardmenu's en extra's zijn al vertaald in de app.
- **Back-up van de Android-ondertekensleutel** zodra je hem aanmaakt (zie `native/android/README.md`).
- Lettertypes TTF voor de Apple TV-app (zie `native/appletv/README.md`).
