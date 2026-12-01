# Villa Amano TV — Android app

Native shell for the room TVs (Android TV / Google TV) and for Android phones and tablets.
Package `be.villaamano.tv`, app name "Villa Amano".

The app is one full-screen WebView that loads

- `https://www.villa-amano.be/cast?platform=android-tv` on a TV (device with the leanback feature),
- `https://www.villa-amano.be/cast?platform=android-mobile` on everything else,

and adds what a web page cannot do itself: starting other apps, listing installed apps, wiping
app logins between guests, starting after boot, and updating itself.

## What is in here

| Path | What |
|---|---|
| `app/src/main/java/be/villaamano/tv/MainActivity.kt` | Full-screen WebView, Back key, offline page, link rules |
| `…/AmanoBridge.kt` | `window.AmanoTV` JavaScript bridge |
| `…/BootReceiver.kt` | Opens the app after boot |
| `…/AdminReceiver.kt` | Device admin component, needed to become device owner |
| `…/UpdateChecker.kt` | Self-update through `cast/version.json` |
| `app/src/main/assets/offline.html` | "Geen verbinding" page |
| `setup-tv.sh` | Installs and configures one TV over adb |

### JavaScript bridge (`window.AmanoTV`)

| Call | Result |
|---|---|
| `launchApp(pkg, fallbackUrl)` | Starts the app: leanback intent → normal launch intent → Play Store app → Play Store web page. With an empty `pkg` it opens `fallbackUrl`. Returns `true` when something was started. |
| `installedApps()` | JSON string `[{pkg,label,icon}]`: launchable apps, max 80, without this app. `icon` is a 96 px PNG data URL of at most 20 KB, or `""`. |
| `platform()` | `"android-tv"` or `"android-mobile"` |
| `version()` | versionName, for example `"1.0.0"` |
| `resetApps(json)` | `json` = JSON array of package names. Returns JSON string `{"owner":bool,"cleared":[…],"failed":[…]}`. Only clears data when the app is device owner. Blocks up to 20 s. |
| `isDeviceOwner()` | `true` / `false` |
| `openAppSettings(pkg)` | Opens the system "App info" page of that app (guided reset) |

The Back key calls `window.amanoBack()` in the page and never closes the app. D-pad, Enter and
media keys reach the page as normal key events.

## Requirements

- Android Studio (Ladybug 2024.2 or newer), or JDK 17+ with the Android SDK (platform 35, build-tools 35).
- Gradle 8.11.1 through the wrapper. Android Gradle Plugin 8.7.3, Kotlin 2.0.21.

The wrapper **jar and scripts are not in the repo** (`gradle/wrapper/gradle-wrapper.properties` is).
Android Studio does not need them. For the command line, create them once:

```bash
cd native/android
gradle wrapper --gradle-version 8.11.1     # needs any locally installed Gradle 8.x
```

This writes `gradlew`, `gradlew.bat` and `gradle/wrapper/gradle-wrapper.jar`; commit those three.

## Build

### Android Studio

1. File → Open → `native/android`. Let the Gradle sync finish (it downloads Gradle and the plugins).
2. Debug build on a connected device: Run ▶.
3. Release APK: Build → Generate App Bundles or APKs → Build APK(s) with the `release` variant
   selected in Build Variants, or run the Gradle task `assembleRelease`.

### Command line

```bash
cd native/android
echo "sdk.dir=$HOME/Library/Android/sdk" > local.properties    # or set ANDROID_HOME
./gradlew assembleDebug        # app/build/outputs/apk/debug/app-debug.apk
./gradlew assembleRelease      # app/build/outputs/apk/release/app-release.apk
```

Without a keystore (next section) the release task still works but writes
`app-release-unsigned.apk`, which cannot be installed.

### Pointing a debug build at another server

The base URL is the BuildConfig field `BASE_URL`. Release builds always use
`https://www.villa-amano.be`. A debug build can use something else:

```bash
./gradlew assembleDebug -PamanoBaseUrl=http://192.168.1.20:3000
```

Debug builds allow plain http and Chrome remote debugging (`chrome://inspect`); release builds do not.

## Signing

Every update must be signed with the **same key** as the version already on the TVs. Android
refuses anything else.

### Create the keystore (once)

The keystore and its passwords live **outside the repository**:

```bash
mkdir -p ~/.villa-amano && chmod 700 ~/.villa-amano
keytool -genkeypair -v \
  -keystore ~/.villa-amano/villa-amano-tv.jks \
  -alias villa-amano-tv \
  -keyalg RSA -keysize 4096 -validity 10000
```

`keytool` asks for a password and for name fields. Then create
`~/.villa-amano/keystore.properties`:

```properties
storeFile=villa-amano-tv.jks
storePassword=<the keystore password>
keyAlias=villa-amano-tv
keyPassword=<the key password, normally the same>
```

```bash
chmod 600 ~/.villa-amano/keystore.properties ~/.villa-amano/villa-amano-tv.jks
```

`storeFile` is relative to the folder of `keystore.properties` (an absolute path also works).
To keep the file somewhere else, set `VILLA_AMANO_KEYSTORE_PROPERTIES=/path/to/keystore.properties`.
When the file is missing the project still opens and builds debug; only release signing is skipped.

### Back up the signing key

> **Back up `villa-amano-tv.jks` and both passwords now**, in two places (for example the
> password manager and an encrypted USB stick in the safe).
> If the key is lost, no update can ever be installed over the existing app: every TV would have
> to be reset by hand (remove device owner, uninstall, install, pair again).
> Never commit the keystore or `keystore.properties`. The `.gitignore` here blocks them as a last line of defence.

### Check a signed APK

```bash
$ANDROID_HOME/build-tools/35.0.0/apksigner verify --print-certs app/build/outputs/apk/release/app-release.apk
```

## Releasing an update

The app checks `https://www.villa-amano.be/cast/version.json` every time it starts. When `code`
there is higher than the installed versionCode, it downloads the APK and opens the system
installer. Staff confirm once with the remote.

1. Raise `versionCode` (by 1) and `versionName` in `app/build.gradle.kts`.
2. `./gradlew assembleRelease`
3. Copy the APK into the website (from the repo root):
   ```bash
   cp native/android/app/build/outputs/apk/release/app-release.apk cast/app.apk
   ```
4. Set the same numbers in `cast/version.json`:
   ```json
   { "version": "1.0.1", "code": 2, "apk": "/cast/app.apk" }
   ```
5. Commit `cast/app.apk` and `cast/version.json`, deploy the site.
6. Each TV offers the update at its next app start (restart the TV or the app). The first time,
   Android may ask to allow "Install unknown apps" for Villa Amano: allow it once.

The APK must be served from the same host as `version.json`; anything else is ignored. A file that
is not a newer `be.villaamano.tv` APK is ignored too.

## Installing a room TV

Per room, about five minutes. You need a computer with `adb` (Android platform-tools) on the same
network as the TV.

### 1. Prepare the TV

1. **No account on the TV yet.** Android only allows a device owner on a device without accounts.
   - New or factory-reset TV: go through the setup and skip signing in to Google where possible
     ("Set up basic TV" on Google TV).
   - TV that is already signed in: Settings → Accounts & sign-in → remove every account.
   - You can sign in again **after** step 3. That is allowed and is needed if the streaming apps
     must be installed or updated from the Play Store.
2. Enable developer mode: Settings → System → About → press **Android TV OS build** seven times.
3. Settings → System → Developer options → switch on **USB debugging** (and "Network debugging" /
   "Wireless debugging" when the TV has that switch).
4. Note the IP address: Settings → Network & Internet → the connected network.

### 2. Run the script

```bash
cd native/android
./setup-tv.sh 192.168.1.50                 # uses app/build/outputs/apk/release/app-release.apk
./setup-tv.sh 192.168.1.50 ~/Downloads/app.apk
./setup-tv.sh 192.168.1.50 --kiosk         # also makes Villa Amano the home screen
```

The first time, the TV asks "Allow USB debugging?": choose **Always allow**, then run the script again.

The script does, in order:

1. `adb connect <ip>:5555`
2. `adb install -r <apk>`
3. `adb shell dpm set-device-owner be.villaamano.tv/.AdminReceiver`
4. with `--kiosk`: `adb shell pm disable-user --user 0 com.google.android.apps.tv.launcherx`
   (undo: `adb shell pm enable com.google.android.apps.tv.launcherx`)
5. `adb shell am start -n be.villaamano.tv/.MainActivity`

If step 3 fails with a message about accounts, remove all accounts (step 1.1) and run it again.

### 3. Pair and finish

1. The TV shows a pairing code. In the Operations Center → Smart TV, link the code to the room.
2. Sign in to Google again if needed and install the streaming apps.
3. In the Operations Center → Smart TV → Apps, check that the apps reported by this TV are there.
4. Switch "USB debugging" off again if the TV is on a network that guests can reach.

### Starting after boot

`BootReceiver` opens the app after `BOOT_COMPLETED` (and `QUICKBOOT_POWERON` on TVs that send it).
Android 10 and newer block apps from opening a screen from the background, with two exceptions
that matter here:

- the app is **device owner** (done by `setup-tv.sh`): the start is allowed;
- the app is the **HOME app** (`--kiosk`, or chosen as home app): the system starts it itself.

Without either, Android silently ignores the start and the TV boots to its normal home screen.

### Resetting apps between guests

With device owner, `AmanoTV.resetApps([...])` clears the data of the listed apps (logins,
watch history) through `DevicePolicyManager.clearApplicationUserData`. Without device owner the
web app falls back to the guided reset: it opens each app's system page with
`AmanoTV.openAppSettings(pkg)` and staff choose "Clear data".

## Checking package names

The Apps tab in the Operations Center needs the exact package name of each streaming app.
They differ between Google TV and phones (Netflix: `com.netflix.ninja` on TV,
`com.netflix.mediaclient` on phones).

```bash
adb connect 192.168.1.50:5555
adb shell pm list packages                          # everything
adb shell pm list packages -3                       # only apps installed by the user
adb shell pm list packages | grep -i -E 'netflix|youtube|disney|prime|amazon|spotify|vrt|vtm|streamz'
adb shell dumpsys window | grep -E 'mCurrentFocus'  # package of the app that is on screen now
```

The app also reports its own list (`installedApps()` → `tv-apps-report`), visible in the Apps tab.

## Removing the app from a TV

A device owner cannot simply be uninstalled.

- Builds installed as test-only (Android Studio Run ▶, or `adb install -t`):
  `adb shell dpm remove-active-admin be.villaamano.tv/.AdminReceiver`, then `adb uninstall be.villaamano.tv`.
- Every other build, including the release APK: Android does not allow removing the device owner
  over adb. Factory-reset the TV. Keep one test TV for experiments.
- Stock launcher back after `--kiosk`: `adb shell pm enable com.google.android.apps.tv.launcherx`.

## Notes and limits

- Only `https://*.villa-amano.be` (and the debug `BASE_URL` host) is opened inside the WebView.
  Other links go to another app when one can handle them; a TV without a browser ignores them.
- When the page cannot be loaded, `offline.html` is shown and the app tries again every 30 s
  (and immediately when the app comes back to the front).
- On a 1080p TV the WebView reports a CSS viewport of 960 × 540 at device pixel ratio 2 unless the
  page sets its own viewport width (for example `<meta name="viewport" content="width=1920">`).
- `QUERY_ALL_PACKAGES` and `REQUEST_INSTALL_PACKAGES` are fine for a sideloaded app; Google Play
  would not accept them without a declaration. This app is not meant for the Play Store.
- Older Android TV (before Google TV) uses the launcher `com.google.android.tvlauncher`; `--kiosk`
  targets the Google TV launcher `com.google.android.apps.tv.launcherx`.
