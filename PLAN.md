# Villa Amano TV — plan

Branch `feat/villa-amano-tv`. Source of truth: "Villa Amano TV — Complete Build Spec" (1 Dec 2026).

## Files

| Path | Change |
|---|---|
| `api/ops.js` | Extend `tv-state`, `tv-get`, `tv-room`, `tv-default`, `menus-save`, `order-status`; new `tv-order`, `tv-pin`, `tv-apps-report`, `tv-reset`, `tv-reset-done`, `tv-apps-get/save/delete`; shared `placeOrder()`; store `tvapps` |
| `cast/index.html`, `cast/app.js`, `cast/app.css`, `cast/i18n.js` | New TV web app (plain JS, no build) |
| `cast/manifest.webmanifest`, `cast/version.json` | Home-screen install, APK update check |
| `tv/index.html` | Redirect to `/cast` (same origin, so the pairing secret in localStorage is kept) |
| `vercel.json` | Rewrite `/cast`, redirect `/tv`, noindex + no-cache headers |
| `ops/index.html` | Smart TV: room status, Apps tab, reset + test message, new default fields; "via tv" on orders; menu translations |
| `native/android/` | Kotlin WebView app `be.villaamano.tv`, bridge `AmanoTV`, boot receiver, device owner, `setup-tv.sh`, README |
| `native/appletv/` | SwiftUI tvOS 17 app, same API |
| `test/tv-api.test.js`, `test/cast-shots.js` | API tests (node) and headless screenshots |
| `DONE.md` | Results, screenshots, device tests |

## API contract (`/api/ops?a=…`)

TV calls send `x-tv: <secret>`, `x-tv-platform: android-tv | android-mobile | appletv | ios | web`, `x-tv-version: <app version>`.

### `tv-pair-start` POST (unchanged) → `{ code, secret }`

### `tv-state` GET, optional `&v=<last v>`
- Not paired: `{ paired:false, code }` or `{ paired:false, expired:true }` (start pairing again).
- Paired and `v` equal to the server's: `{ paired:true, v, same:true, reset }` (cheap poll).
- Otherwise the full state:

```jsonc
{
  "paired": true, "v": 42, "date": "2026-12-01", "time": "08:12",   // Brussels time
  "lang": "nl",                       // from the reservation, else nl
  "screen": { "room": "sun", "roomName": "Sunstone", "no": 3, "title": "Welkom, Jason", "sub": "Rest · Create · Be",
              "bg": "villa-avond", "lines": ["…"], "personal": true, "firstName": "Jason" },
  "stay": null | { "key": "a1b2c3", "from": "2026-11-30", "to": "2026-12-02", "guests": 2, "breakfast": true },
  "apps": [ { "id": "netflix", "name": "Netflix", "icon": "data:image/png;base64,… or ''", "color": "#E50914",
              "pkg": "com.netflix.ninja", "scheme": "nflx://", "web": "https://www.netflix.com" } ],
  "menus": [ { "id": "classic", "name": "Amano Classic", "tag": "Meest gekozen", "price": 25, "items": ["…"], "img": "ontbijt-classic",
               "name_fr": "", "name_en": "", "name_de": "", "items_fr": [], "items_en": [], "items_de": [] } ],
  "extras": [ { "id": "prosecco", "name": "Prosecco", "price": 6.5 } ],
  "order": null | { "id": "VA-123456", "date": "2026-12-02", "time": "08:30", "where": "kamer", "status": "nieuw",
                    "items": [ { "name": "Amano Classic", "qty": 2 } ], "extras": ["Prosecco"], "total": 0, "included": 2 },
  "info": { "wifiName": "", "wifiPass": "", "whatsapp": "", "review": "", "video": true, "email": "info@villa-amano.com" },
  "today": [ { "date": "2026-12-06", "time": "14:00 – 17:00", "title": "…", "text": "…", "price": "Gratis" } ],  // today + next events, max 4
  "reset": false,                     // true = wipe app logins, then call tv-reset-done
  "msg": null | { "text": "Testbericht", "t": 1796150000000 }
}
```

`pkg` is the Google TV package on `android-tv`, the phone package on `android-mobile`, empty elsewhere.
Order statuses are the ones the Operations Center already uses: `nieuw`, `bereiding`, `geleverd`, `geannuleerd` (the TV shows them as ontvangen → in bereiding → geserveerd).

### `tv-order` POST
Body `{ date, time, where: "kamer"|"terras", items: [{id, qty}], extras: [id] }` → `{ ok, id, total, included }` or `{ error }` (400/409/429).
Rules: date after arrival, up to and including departure; today only before 09:30 and at least 45 min ahead; time 07:30–10:30 on the quarter; one order per room per date, a new one replaces an order still `nieuw`; max 10 calls per hour per TV. Same pricing as the portal through `placeOrder(stay, body, via)`.

### Other TV actions
- `tv-pin` POST `{ pin }` → `{ ok }` — staff PIN for the guided reset screen.
- `tv-apps-report` POST `{ apps: [{ pkg, label, icon }] }` (max 80, icon PNG data URL ≤ 20 KB).
- `tv-reset-done` POST `{ cleared: [pkg], mode: "owner"|"guided" }`.

### Staff actions (existing session + roles)
- `tv-get` → adds per room `platform`, `version`, `lang`, `guest`, `resetPending`; plus `info`.
- `tv-room` → adds `test: true` (test message). `tv-reset` POST `{ room }` (owner, receptie).
- `tv-default` → adds `wifiName`, `wifiPass`, `whatsapp`, `review`, `video`, `pin`.
- `tv-apps-get` → `{ apps, installed }`; `tv-apps-save` POST `{ app }` or `{ order: [ids] }`; `tv-apps-delete` POST `{ id }` (owner). Every save bumps `tv.v`.
- `order-status`, `menus-save`, `event-save/del` bump `tv.v` so TVs refresh within one poll.

## Android bridge (`window.AmanoTV`)
`launchApp(pkg, fallbackUrl)`, `installedApps()` → JSON string `[{pkg,label,icon}]`, `platform()`, `version()`, `resetApps(json)` → JSON string `{owner, cleared:[…], failed:[…]}`, `isDeviceOwner()`, `openAppSettings(pkg)`.
Back key → `window.amanoBack()`.

## Acceptance tests — how each is checked

| # | Check |
|---|---|
| 1–3, 5–9, 12 (server side), 19 | `node test/tv-api.test.js` against the handler with the in-memory store |
| 1, 4, 13, 14, 15, 18 | `node test/cast-shots.js`: headless Chrome at 1920×1080 against a local server, keyboard only, screenshot of every screen |
| 10, 11, 12 (device), 16, 17 | Device tests for Jason, exact steps in `DONE.md` |
