#!/usr/bin/env bash
# Villa Amano TV · eenmalig: maakt de Android-ondertekensleutel en zet hem als GitHub-secrets,
# zodat GitHub de APK bouwt en op www.villa-amano.be/cast/app.apk zet.
# Draai op je Mac in de map van de repo:  bash native/android/maak-sleutel.sh
set -euo pipefail
REPO="${REPO:-BLVJeezy/hotel-bilzen}"
DIR="$HOME/Villa-Amano-sleutel"
KS="$DIR/villa-amano-release.jks"

command -v gh >/dev/null || { echo "GitHub CLI ontbreekt: brew install gh && gh auth login"; exit 1; }
gh auth status >/dev/null 2>&1 || { echo "Eerst inloggen: gh auth login"; exit 1; }
[ -d /opt/homebrew/opt/openjdk@17/bin ] && export PATH="/opt/homebrew/opt/openjdk@17/bin:$PATH"
if ! command -v keytool >/dev/null || ! keytool -help >/dev/null 2>&1; then
  echo "Java ontbreekt: brew install openjdk@17 en daarna opnieuw."; exit 1
fi

mkdir -p "$DIR"; chmod 700 "$DIR"
if [ -f "$KS" ]; then
  echo "Sleutel bestaat al: $KS (wordt hergebruikt)."
  read -r -s -p "Wachtwoord van die sleutel: " PASS; echo
else
  PASS="$(openssl rand -hex 16)"
  keytool -genkeypair -v -keystore "$KS" -storetype PKCS12 -alias villaamano -keyalg RSA -keysize 4096 -validity 10000 \
    -storepass "$PASS" -keypass "$PASS" -dname "CN=Villa Amano, O=Villa Amano, L=Bilzen, C=BE" >/dev/null
  printf 'Villa Amano TV · Android-ondertekensleutel\nBestand: %s\nAlias: villaamano\nWachtwoord: %s\n' "$KS" "$PASS" > "$DIR/LEES-MIJ-wachtwoord.txt"
  chmod 600 "$DIR/LEES-MIJ-wachtwoord.txt"
fi

base64 < "$KS" | tr -d '\n' | gh secret set ANDROID_KEYSTORE_BASE64 -R "$REPO"
printf '%s' "$PASS" | gh secret set ANDROID_KEYSTORE_PASSWORD -R "$REPO"
printf '%s' "villaamano" | gh secret set ANDROID_KEY_ALIAS -R "$REPO"
printf '%s' "$PASS" | gh secret set ANDROID_KEY_PASSWORD -R "$REPO"

echo
echo "✓ Secrets staan op GitHub ($REPO)."
echo "✓ Sleutel + wachtwoord: $DIR"
echo "  BELANGRIJK: zet die map ook in je wachtwoordmanager of op een USB-stick. Zonder deze sleutel"
echo "  kan geen enkele tv nog updates installeren."
echo
echo "Volgende stap: push de branch (git push -u origin claude/villa-amano-tv-v2)."
echo "GitHub bouwt de APK dan vanzelf (tabblad Actions, ± 5 min) en zet hem in cast/app.apk."
echo "Was de branch al gepusht? Dan: gh run rerun --failed -R $REPO, of push een nieuwe commit."
