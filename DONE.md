# Villa Amano TV — result

Branch `feat/villa-amano-tv`, 7 commits, **not pushed and not deployed**. Nothing has run on a real TV yet.

## What was verified here

| Run | Result |
|---|---|
| `node test/tv-api.test.js` | 68 of 68 pass (handler with the in-memory store) |
| `node test/cast-shots.js` | 56 of 56 pass (headless Chromium, 1920×1080, keyboard only, plus a 390×844 touch phone) |
| `node test/ops-shots.js` | 16 of 16 pass (Operations Center as owner and as keuken) |
| `xcodebuild … -sdk appletvsimulator build` | Build succeeded |
| Android project | **Not compiled**: no Android SDK or Gradle on this Mac |

The browser tests need `playwright-core` and a Chromium; set `PW_CORE` and `PW_CHROME` if they live somewhere else.
Try it by hand: `node test/serve.js` → `http://localhost:4173/cast` and `/admin`.

## Acceptance tests

| # | Test | Status | How |
|---|---|---|---|
| 1 | Pairing code on a new device | Pass | browser |
| 2 | Link the code → Home with room name | Pass, 4.5 s | browser + API |
| 3 | Reservation for Jason → "Welkom, Jason" | Pass, 13 s | browser + API |
| 4 | Arrows, OK, Back only | Pass: 165 key presses, focus ring visible every time; Back returns to Home | browser |
| 5 | Amano Classic × 2, tomorrow 08:30, room | Pass: "via tv", €0, staff mail | browser + API |
| 6 | Status follows the Operations Center | Pass, 4.4 s | browser |
| 7 | Order outside the stay / empty room | Pass | API |
| 8 | Add an app from the installed list, move it first | Pass | API + Operations Center |
| 9 | Turn Netflix off | Pass | API + Operations Center |
| 10 | Power off and on → app opens | **Device test** | |
| 11 | Netflix, YouTube, Disney+, Prime Video open | **Device test** | |
| 12 | Kamer resetten | Server, PIN and guided screen pass; wiping logins is a **device test** | |
| 13 | FR, EN, DE | Pass: no Dutch fixed text left | browser |
| 14 | Network off | Pass: last screen stays, "Geen verbinding", recovers | browser |
| 15 | Idle after 10 minutes | Pass with the timer shortened to 4 s (`?idle=4`) | browser |
| 16 | Apple TV | Builds; **never run** (no tvOS simulator runtime here) | |
| 17 | iPhone | Pass in an emulated phone; a real iPhone is a **device test** | |
| 18 | Home ready in under 3 s | 75 ms on reload from the local server; on Wi-Fi is a **device test** | |
| 19 | Existing site, portal ordering, Operations Center | Portal order, menus API and pairing pass; other Operations Center tabs open without errors | API + browser |

Screenshots of every screen: `docs/tv/` (01–25 the TV app, 30–37 the Operations Center).

## Where the build differs from the spec

- **Order statuses.** The spec lists four steps (nieuw → in bereiding → onderweg → geserveerd) and also says to use the statuses the Operations Center already has. Those are `nieuw`, `bereiding`, `geleverd`, so the TV shows three: Ontvangen → In bereiding → Geserveerd. There is no "onderweg".
- **"Every screen in at most 2 presses."** From the first app tile: Ontbijt is 2 presses, Villa Amano 4, Vandaag 5, Contact 6, Alle apps 6. Every screen is one level below Home. In the breakfast steps Back goes one step back; from step 1 it goes Home.
- **App icons.** The five starting apps have no logo files in the repo, so they show a coloured tile with a letter until a Google TV reports its installed apps; then the real icon is used automatically.
- **Events** come from the live `agenda` store (what the Operations Center edits), not the static `agenda.json`.
- **Other languages.** In FR/EN/DE the Home lines and greeting use built-in translations; the Dutch texts typed in Standaardscherm only show in NL. A custom title per room shows as typed in every language.
- **Language of the guest.** Reservations have no language field today, so every stay starts in NL. Staff can set it per room (Smart TV → Kamers → Aanpassen); the guest can switch on the Villa Amano screen.
- **Staff PIN** for the guided reset defaults to `1234`. Change it in Smart TV → Standaardscherm.
- **Fonts.** The web app uses the self-hosted Cormorant Garamond and Jost; Wittgenstein still loads from Google Fonts like the main site. The Apple TV app falls back to system fonts until `native/appletv/fetch-fonts.sh` is run (I did not download anything).
- **Not built:** ambient sound (`villa-amano-sfeer.mp3`), marked optional in the spec. Room videos are used when a room photo is chosen as background.
- **`cast/app.apk` does not exist yet.** Build and sign it with `native/android/README.md`, then copy it there.
- **Android banner** is a vector drawable; if a launcher shows it blank, export a 320×180 PNG.
- **`_mail.js`** got one small addition (`capture`) so tests can catch mails.

## Device tests for Jason

Deploy the branch first (a Vercel preview is enough; pairing codes come from that deployment's Operations Center).

**A. Build the APK** (once, on a machine with Android Studio)
1. Open `native/android` in Android Studio and let it sync.
2. Create the keystore and `~/.villa-amano/keystore.properties` as in `native/android/README.md`. Back up the keystore.
3. Build → Generate Signed APK (release). Copy it to `cast/app.apk`, commit, deploy.

**B. Google TV Streamer** (tests 10, 11, 12, 18)
1. Factory-reset, join the hotel Wi-Fi, skip the Google account.
2. Developer options → network debugging on. Note the IP.
3. `cd native/android && ./setup-tv.sh <ip> ../../cast/app.apk`
4. Sign in with the shared Google account; install Netflix, YouTube, Disney+, Prime Video, Spotify.
5. `adb shell pm list packages | grep -E "netflix|youtube|disney|amazon|spotify"` and compare with Smart TV → Apps.
6. Open Villa Amano, pair the code in Smart TV → Kamers → Koppel tv.
7. **Test 10:** unplug the power, plug it back in. Villa Amano should open by itself; the Home button should return to it.
8. **Test 11:** press each app tile. Uninstall one app and press its tile: the Play Store page should open.
9. **Test 12:** sign in to Netflix, then press Kamer resetten in the Operations Center. Within 30 s Netflix should be signed out and the log should show "app-logins gewist (automatisch)".
10. **Test 18:** from a cold start, time until Home is usable; move focus across both rows and check it stays smooth.
11. Check Back on Home does nothing, the video plays, and after 10 minutes the idle film starts.

**C. Apple TV** (test 16): follow `native/appletv/README.md` (team, `./fetch-fonts.sh`, TestFlight). Pair, order a breakfast, press an app tile. Check layout on every screen: it has never been seen running.

**D. iPhone** (test 17): open `/cast` in Safari → Deel → Zet op beginscherm → open → pair to a room → order a breakfast by touch.

## Still needed from Jason

Wi-Fi name and password, WhatsApp number and review link (fill in under Smart TV → Standaardscherm), a Google TV Streamer, the shared Google account, an Apple Developer account and Apple TV, and optionally FR/EN/DE menu names (Menu's → Vertalingen).
