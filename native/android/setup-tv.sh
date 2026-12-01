#!/usr/bin/env bash
# Villa Amano TV · één Google TV klaarzetten (stap 4–6 uit de installatie).
# Gebruik: ./setup-tv.sh <ip-van-de-tv> [pad/naar/app.apk]
# Vooraf: tv gereset, verbonden met de hotel-wifi, GEEN Google-account toegevoegd, netwerk-debugging aan.
set -euo pipefail
IP="${1:?Gebruik: ./setup-tv.sh <ip-van-de-tv> [app.apk]}"
APK="${2:-app/build/outputs/apk/release/app-release.apk}"
PKG="be.villaamano.tv"

command -v adb >/dev/null || { echo "adb niet gevonden. Installeer Android platform-tools."; exit 1; }
if [ ! -f "$APK" ]; then
  echo "APK niet gevonden op $APK, ik download de laatste versie…"
  curl -fsSL -o /tmp/villa-amano.apk https://www.villa-amano.be/cast/app.apk; APK=/tmp/villa-amano.apk
fi

echo "1/5 Verbinden met $IP (bevestig op de tv als erom gevraagd wordt)…"
adb connect "$IP:5555" >/dev/null; sleep 2
adb -s "$IP:5555" wait-for-device
D="adb -s $IP:5555"

echo "2/5 Installeren…"
$D install -r -g "$APK"

echo "3/5 Device owner instellen (automatisch logins wissen + vast beginscherm)…"
if $D shell dpm set-device-owner "$PKG/.AdminReceiver"; then OWNER=1; else
  OWNER=0; echo "   ⚠ Lukte niet. Meestal staat er al een Google-account op de tv. Reset de tv en sla inloggen over, of ga verder zonder (begeleide reset)."; fi

echo "4/5 Rechten: na opstarten zelf openen…"
$D shell appops set "$PKG" SYSTEM_ALERT_WINDOW allow || true
$D shell cmd notification allow_listener "$PKG/$PKG.MediaListener" || true   # mini-balk: zien wanneer Netflix e.a. afspelen
$D shell settings put secure screensaver_enabled 0 || true

read -r -p "5/5 Google TV-startscherm uitschakelen zodat alleen Villa Amano overblijft? Eerst op één tv testen. [j/N] " a
if [[ "${a:-n}" =~ ^[jJyY]$ ]]; then
  $D shell pm disable-user --user 0 com.google.android.apps.tv.launcherx || true
  echo "   Ongedaan maken: $D shell pm enable com.google.android.apps.tv.launcherx"
fi

$D shell am start -n "$PKG/.MainActivity" >/dev/null
echo
echo "✓ Klaar. Op de tv staat nu de koppelcode."
[ "$OWNER" = 1 ] && echo "  Device owner: aan (automatische reset)." || echo "  Device owner: uit (begeleide reset met personeelspincode)."
echo "  Verder: log in met het gedeelde Villa Amano Google-account, installeer Netflix, YouTube, Disney+, Prime Video, Spotify,"
echo "  zet slaapstand na 4 uur, HDMI-CEC aan, en koppel de code in het Operations Center (Smart TV → kamer → Koppel tv)."
