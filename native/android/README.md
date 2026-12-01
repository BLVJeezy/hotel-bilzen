# Villa Amano TV · Android (Google TV, Chromecast met Google TV, Android-telefoon/tablet)

Eén APK voor alle Android-toestellen. De app is een volledig scherm met de web-app `https://www.villa-amano.be/cast`,
plus een kleine brug (`window.AmanoTV`) voor wat een website niet kan: andere apps openen, de geïnstalleerde apps doorgeven,
logins wissen en na het opstarten zelf openen.

| Bestand | Wat |
|---|---|
| `MainActivity.kt` | WebView, Terug-knop via `window.amanoBack()`, Home-knop, offline-pagina, vast beginscherm als device owner |
| `AmanoBridge.kt` | `launchApp`, `installedApps`, `resetApps`, `openAppSettings`, `platform`, `version` (alleen vanaf villa-amano.be) |
| `Receivers.kt` | Opstarten (`BootReceiver`), device owner (`AdminReceiver`), update-installatie |
| `UpdateChecker.kt` | Leest `/cast/version.json` en installeert een nieuwere APK |
| `assets/offline.html` | Villa Amano-scherm zonder internet, probeert elke 30 s opnieuw |
| `setup-tv.sh` | Installatie van één tv in één commando |

## Bouwen zonder Android Studio (aanbevolen)

GitHub bouwt de APK zelf met `.github/workflows/tv-apk.yml`:

1. Eenmalig op je Mac, in de repo: `bash native/android/maak-sleutel.sh` (maakt de ondertekensleutel in
   `~/Villa-Amano-sleutel/` en zet hem als vier GitHub-secrets).
2. Push. Bij elke wijziging in `native/android/` bouwt GitHub een getekende APK, zet hem in `cast/app.apk`
   en `cast/version.json` (oplopend versienummer) en commit dat. Vercel zet hem online; de tv's updaten zichzelf.
3. De APK staat ook als download onder Actions → de laatste run → Artifacts.

Zonder secrets bouwt GitHub alleen een test-APK (debug) als download, en zet die niet online.

## Bouwen op je eigen computer

Vereist: Android Studio (Ladybug of nieuwer) of JDK 17 + Android SDK 35.

```bash
cd native/android
gradle wrapper --gradle-version 8.11.1        # eenmalig, maakt ./gradlew
./gradlew assembleRelease
cp app/build/outputs/apk/release/app-release.apk ../../cast/app.apk
```

Daarna `cast/app.apk` committen en pushen; Vercel zet hem online op `www.villa-amano.be/cast/app.apk`.

### Ondertekenen (eenmalig)

```bash
keytool -genkeypair -v -keystore ~/villa-amano-release.jks -alias villaamano \
  -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Villa Amano, O=Villa Amano, C=BE"
```

Maak `native/android/keystore.properties` (staat in `.gitignore`, nooit committen):

```
storeFile=/Users/<jij>/villa-amano-release.jks
storePassword=…
keyAlias=villaamano
keyPassword=…
```

**Bewaar een back-up van de .jks en de wachtwoorden** (bv. in je wachtwoordmanager). Zonder dezelfde sleutel kan
geen enkele tv nog een update installeren; dan moet elke tv opnieuw ingesteld worden.

### Nieuwe versie uitbrengen

1. Verhoog `versionCode` en `versionName` in `app/build.gradle.kts`.
2. Bouw, kopieer naar `cast/app.apk`.
3. Zet hetzelfde `versionCode` in `cast/version.json`.
4. Push. Elke tv installeert de update bij de volgende start (stil als device owner, anders bevestigt het personeel één keer).

## Een tv installeren

```bash
./setup-tv.sh 192.168.1.42
```

Zie de stappen in de spec (Installatie per toestel) en de uitleg die het script toont. Eerste keer: test stap 5
(Google TV-startscherm uitschakelen) op één tv.

## Pakketnamen controleren

```bash
adb shell pm list packages | grep -E "netflix|youtube|disney|amazon|spotify|vrt|streamz|goplay"
```

Klopt een pakketnaam niet, pas ze aan in het Operations Center (Smart TV → Apps → Wijzig). Apps die op de tv staan
verschijnen daar ook vanzelf onder "App toevoegen", met hun echte icoon.
