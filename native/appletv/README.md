# Villa Amano TV — Apple TV app

Native SwiftUI app for tvOS 17 and later. Bundle id `be.villaamano.tv`, display name "Villa Amano".
It talks to the same API as the web TV app (`/api/ops?a=tv-…`, see `PLAN.md` in the repository root)
and shows the same content: Home, Ontbijt bestellen, Alle apps, Villa Amano, Vandaag & omgeving, Contact.

## Files

| Path | What |
|---|---|
| `VillaAmanoTV.xcodeproj` | Xcode project (hand-written, one target, one shared scheme `VillaAmanoTV`) |
| `VillaAmanoTV/App.swift` | App and scene delegate, `RemoteWindow` (idle timer input), `RootView` |
| `VillaAmanoTV/API.swift` | Base URL, lenient JSON models, API client, Keychain |
| `VillaAmanoTV/Store.swift` | App state, pairing, polling, idle, language, order and reset actions |
| `VillaAmanoTV/Strings.swift` | All fixed texts in NL, FR, EN and DE |
| `VillaAmanoTV/Theme.swift` | Colours, font helper with fallback, Brussels time helpers |
| `VillaAmanoTV/Components.swift` | Focus style, buttons, remote images, QR codes, looping video, app tiles |
| `VillaAmanoTV/HomeView.swift` | Home, video background, opening apps |
| `VillaAmanoTV/BreakfastView.swift` | Ordering in four steps and the order status |
| `VillaAmanoTV/InfoViews.swift` | Alle apps, Villa Amano, Vandaag & omgeving, Contact |
| `VillaAmanoTV/SystemViews.swift` | Pairing, idle film, offline badge, message banner, app hint card, staff reset card |
| `VillaAmanoTV/Assets.xcassets` | App icon (layered), Top Shelf images, bundled logo, launch colour |
| `VillaAmanoTV/Info.plist` | Bundle settings, `UIAppFonts`, `LSApplicationQueriesSchemes`, `VABaseURL` |
| `tools/make-assets.swift` | Regenerates the icon, Top Shelf and logo images from the site's `img/` folder |
| `Fonts/README.md`, `fetch-fonts.sh` | The three fonts (not in the repository) |

## Open and build

Requirements: a Mac with Xcode 16 or later and the tvOS SDK. No packages, no other tools.

In Xcode: open `native/appletv/VillaAmanoTV.xcodeproj`, choose the scheme **VillaAmanoTV** and an
Apple TV simulator or a real Apple TV, press Run.

On the command line (simulator, no signing):

```sh
cd native/appletv
xcodebuild -project VillaAmanoTV.xcodeproj -scheme VillaAmanoTV \
  -sdk appletvsimulator -configuration Debug \
  -derivedDataPath build CODE_SIGNING_ALLOWED=NO build
```

The result is `build/Build/Products/Debug-appletvsimulator/VillaAmanoTV.app`. The `build/` folder is git-ignored.

### Test against another server

The base URL is one constant (`Config.defaultBaseURL` in `API.swift`, `https://www.villa-amano.be`).
Override it without changing code:

- launch argument: `-VABaseURL http://localhost:3000` (Xcode: Product → Scheme → Edit Scheme → Run → Arguments), or
- the `VABaseURL` key in `Info.plist`.

Plain `http` works for local addresses only (`NSAllowsLocalNetworking`). Images and videos come from the same base URL.

## Fonts (one step)

Cormorant Garamond, Jost and Wittgenstein are not in the repository. Run once:

```sh
cd native/appletv
./fetch-fonts.sh
```

and build again. Without the files the app builds and runs with the system serif and system font;
the build log then shows one warning per missing font. Details are in `Fonts/README.md`.

## Set the team

1. Open the project in Xcode, select the target **VillaAmanoTV** → **Signing & Capabilities**.
2. Tick **Automatically manage signing** and choose your team. This fills `DEVELOPMENT_TEAM` in the project.
3. The bundle id `be.villaamano.tv` must be registered to that team (Xcode does this for you the first time).

The app needs no capabilities and no entitlements.

## TestFlight

1. In [App Store Connect](https://appstoreconnect.apple.com) → Apps → **+** → New App: platform **tvOS**,
   name "Villa Amano", bundle id `be.villaamano.tv`.
2. In Xcode set the version (`MARKETING_VERSION`) and raise the build number (`CURRENT_PROJECT_VERSION`) for every upload.
3. Destination **Any tvOS Device (arm64)** → Product → **Archive**.
4. Organizer → **Distribute App** → **TestFlight & App Store** (or **TestFlight Internal Only**) → Upload.
5. In App Store Connect → TestFlight: wait until the build is processed, add it to an internal group
   with the Apple Account that is signed in on the Apple TVs. Internal testers need no review.
6. A TestFlight build expires after 90 days: upload a new build before that, or publish the app
   (unlisted or as a custom app through Apple Business Manager) for a permanent install.

`ITSAppUsesNonExemptEncryption` is already set to `false`, so the export compliance question is not asked.

## Install on each Apple TV

1. Settings → Users and Accounts: sign in with the Apple Account that is a TestFlight tester.
2. App Store → install **TestFlight** → open it → install **Villa Amano**.
3. Open Villa Amano. It shows a 6-digit code.
4. In the Operations Center: **Meer → Smart TV → choose the room → Koppel tv**, type the code.
   Within 5 seconds the TV shows the Home screen of that room.
5. Move the Villa Amano icon to the first place of the top row on the Apple TV Home Screen
   (hold the centre of the clickpad on the icon → Move), so it is the first thing a guest sees
   and its picture shows in the Top Shelf.
6. Recommended settings on the Apple TV:
   - Settings → General → **Sleep After**: Never (or the longest value), so the idle film stays on.
   - Settings → Remotes and Devices → **TV Button**: Home Screen.
   - Settings → Apps → TestFlight: automatic updates on.
   - Settings → General → Restrictions: on, with a passcode, to stop purchases and settings changes by guests.
7. Install the streaming apps the room offers (Netflix, YouTube, Disney+, Prime Video, Spotify) on the same Home Screen.

For many rooms: Apple Configurator or an MDM with **Single App Mode** / **Conference Room Display**
can lock the Apple TV to this app and start it on power-on. That is done in the MDM, not in the app.

## How pairing works

- First start: the app calls `tv-pair-start` and gets `{ code, secret }`. The secret goes into the
  Keychain (`be.villaamano.tv` / `tv-secret`) and is sent as the `x-tv` header from then on.
  Every call also sends `x-tv-platform: appletv` and `x-tv-version: <app version>`.
- The app shows the code and asks `tv-state` every 5 seconds until the staff has paired the TV to a room.
- A code is valid for 15 minutes. When the server answers `expired`, the app asks for a new code
  (at most once a minute).
- When the staff unpairs the TV, the next `tv-state` answers "not paired" and the app is back on the pairing screen.
- Deleting the app deletes the secret: pair again after a reinstall.

## Behaviour in short

- **Polling**: `tv-state&v=<v>` every 15 s, every 5 s for 2 minutes after an order. `same: true` changes nothing.
  A full fetch (no `v`) runs at least every 10 minutes, when the date changes in Brussels and when the app comes to the front.
- **Offline**: the last screen stays, "Geen verbinding" shows bottom right, the app retries every 30 s.
- **Idle**: 10 minutes without remote input → full-screen `film-1080.mp4` loop with the logo. Any press goes back to Home;
  that press is not passed on to a tile. The app sets `isIdleTimerDisabled`, so the system screen saver does not take over.
- **Message** (`msg`): a banner at the top for 60 seconds, once per message.
- **Reset** (`reset: true`): a staff card lists the apps to sign out of. The staff enters the PIN (`tv-pin`),
  then confirms with one button (`tv-reset-done`, mode `guided`).
- **Language**: from `lang` in the state; the NL / FR / EN / DE switch on the Villa Amano screen overrides it
  until `stay.key` changes.
- **Time**: clock, dates and ordering rules use Europe/Brussels, whatever time zone the Apple TV is set to.
- **Menu / Back**: returns to Home (inside the breakfast steps: one step back). On Home the system handles it.

## What tvOS cannot do

- **Start on power-on.** A tvOS app cannot start itself when the Apple TV wakes. The Apple TV opens on the app
  that was in front when it went to sleep, or on its Home Screen. To force this app, use Single App Mode through an MDM.
- **List installed apps.** There is no API for it. The app tiles come from the server (`apps` in `tv-state`),
  set by the staff in the Operations Center. `tv-apps-report` is not used on Apple TV.
- **Start other apps freely.** An app can only be opened through a URL scheme it registered. The app tries
  `UIApplication.open` when the server gives a `scheme`; without one, or when opening fails, it shows
  "Open <name> via het Apple TV-beginscherm". The schemes `nflx`, `youtube`, `disneyplus`, `aiv` and `spotify`
  are declared in `LSApplicationQueriesSchemes`.
- **Clear logins of other apps.** tvOS has no device-owner mode like Android. The reset is always "guided":
  the staff signs out by hand in each app.
- **Web content.** tvOS has no web view, which is why this is a native app and why links are shown as QR codes.
- **Dynamic Top Shelf without an extension.** The Top Shelf shows a static image from the asset catalog.

## Icon and Top Shelf images

They are generated from the site's own images (`img/logo_full.png`, `img/villa-avond.jpg`):

```sh
cd native/appletv
swift tools/make-assets.swift
```

| Asset | Size |
|---|---|
| App Icon (layers Front + Back) | 400 × 240 and 800 × 480 |
| App Icon – App Store (layers Front + Back) | 1280 × 768 |
| Top Shelf Image | 1920 × 720 and 3840 × 1440 |
| Top Shelf Image Wide | 2320 × 720 and 4640 × 1440 |

`villa-avond.jpg` is only 765 × 300, so the Top Shelf picture is soft. Put a larger evening photo
in its place (at least 2320 × 720) and run the script again for a sharp result.
