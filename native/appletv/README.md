# Villa Amano TV · Apple TV (tvOS 17+)

Native SwiftUI-app met dezelfde schermen als de web-app (`/cast`): Home, Ontbijt in 4 stappen, Alle apps, Villa Amano,
Vandaag & omgeving, Contact, koppelen, offline en inactief (sfeerfilm). Dezelfde API (`tv-pair-start`, `tv-state`,
`tv-order`, `tv-lang`, `tv-pin`, `tv-reset-done`), header `x-tv-platform: appletv`. Het tv-geheim staat in de Keychain.

## Bouwen

Vereist: Mac met Xcode 15+ en een Apple Developer-account.

```bash
brew install xcodegen
cd native/appletv
node gen-l10n.js            # teksten uit cast/i18n.js (enkel nodig na tekstwijzigingen)
xcodegen generate           # maakt VillaAmanoTV.xcodeproj
open VillaAmanoTV.xcodeproj
```

In Xcode: kies je Team (Signing & Capabilities), kies een Apple TV 4K als doel en druk op Run.
Voor de kamers: Product → Archive → Distribute → TestFlight.

### Lettertypes

tvOS leest geen .woff2. Download **Cormorant Garamond** en **Jost** als TTF van Google Fonts (OFL-licentie),
hernoem naar `CormorantGaramond.ttf` en `Jost.ttf` en zet ze in `VillaAmanoTV/`. Zonder die bestanden gebruikt de app
de systeemletters; alles werkt verder.

## Wat tvOS wel en niet toelaat

- **Andere apps openen:** tvOS laat een app niet zomaar een andere app starten. Een tegel opent de app enkel als de
  beheerder in het Operations Center (Smart TV → Apps → Wijzig → Apple TV-URL-schema) een schema invult dat de app
  ondersteunt, en dat schema in `project.yml` onder `LSApplicationQueriesSchemes` staat. Anders toont de tv
  "Open Netflix via het Apple TV-beginscherm".
- **Starten bij aanzetten:** niet mogelijk. Zet de app bovenaan het beginscherm, dan toont de Top Shelf de Villa
  Amano-foto en opent de gast hem met één klik.
- **Logins wissen:** tvOS laat geen gegevens van andere apps wissen. Na "Kamer resetten" toont de tv een scherm achter
  de personeelspincode met de apps waarin het personeel moet afmelden.
- **Menu-knop op Home:** gaat naar het Apple TV-beginscherm (Apple verplicht dit); op elk ander scherm terug naar Home.

## Bestanden

| Bestand | Wat |
|---|---|
| `App.swift` | App, navigatie, achtergrond, koppelen, inactief |
| `Store.swift` | API, polling elke 15 s (5 s na een bestelling), Keychain |
| `Model.swift` | `tv-state`-model |
| `Theme.swift` | Merkkleuren, letters, QR (CoreImage), video (AVPlayer), focusstijl (1.06 + gouden rand) |
| `L10n.swift` | NL/FR/EN/DE, gegenereerd uit `cast/i18n.js` |
| `Views/*` | Schermen |
| `Assets.xcassets` | App-icoon (gelaagd) en Top Shelf, gemaakt uit `img/logo_full.png` en `img/villa-avond.jpg` |
