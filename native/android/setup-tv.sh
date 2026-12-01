#!/usr/bin/env bash
#
# Villa Amano TV: install the app on one Android TV / Google TV over the network.
#
#   ./setup-tv.sh <ip-of-the-tv> [path-to-apk] [--kiosk]
#
# Steps: adb connect -> adb install -r -> make the app device owner -> (optional) kiosk -> start.
# Before you run it: on the TV enable Developer options and "USB debugging" / "Network debugging",
# and make sure NO account (Google or other) is signed in yet. See README.md.

set -euo pipefail

PKG="be.villaamano.tv"
ADMIN="$PKG/.AdminReceiver"
ACTIVITY="$PKG/.MainActivity"
STOCK_LAUNCHER="com.google.android.apps.tv.launcherx"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEFAULT_APK="$SCRIPT_DIR/app/build/outputs/apk/release/app-release.apk"

usage() {
  cat <<USAGE
Usage: $(basename "$0") <ip-of-the-tv> [path-to-apk] [--kiosk]

  <ip-of-the-tv>   IP address of the TV, optionally with a port (default port 5555)
  [path-to-apk]    APK to install (default: app/build/outputs/apk/release/app-release.apk)
  --kiosk          also disable the stock Google TV launcher, so Villa Amano is the home screen
USAGE
}

say()  { printf '\n==> %s\n' "$*"; }
fail() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }

KIOSK=0
ARGS=()
for arg in "$@"; do
  case "$arg" in
    --kiosk)   KIOSK=1 ;;
    -h|--help) usage; exit 0 ;;
    -*)        usage >&2; fail "Unknown option: $arg" ;;
    *)         ARGS+=("$arg") ;;
  esac
done

if [ "${#ARGS[@]}" -lt 1 ] || [ "${#ARGS[@]}" -gt 2 ]; then
  usage >&2
  exit 2
fi

IP="${ARGS[0]}"
APK="${ARGS[1]:-$DEFAULT_APK}"
case "$IP" in
  *:*) SERIAL="$IP" ;;
  *)   SERIAL="$IP:5555" ;;
esac

command -v adb >/dev/null 2>&1 || fail "adb not found. Install the Android platform-tools and put adb on your PATH."
[ -f "$APK" ] || fail "APK not found: $APK
Build it first (see README.md) or pass the path: $(basename "$0") $IP /path/to/app-release.apk"

tv() { adb -s "$SERIAL" "$@"; }

# ---------------------------------------------------------------------------------------------
say "Connecting to $SERIAL"
adb connect "$SERIAL" || true
STATE="$(tv get-state 2>&1 || true)"
if [ "$STATE" != "device" ]; then
  fail "The TV at $SERIAL is not ready (adb state: ${STATE:-unknown}).
Hints:
  - TV and this computer must be on the same network; check the IP under Settings > Network.
  - Enable Settings > System > Developer options > USB debugging (and Network/Wireless debugging).
  - If the TV shows 'Allow USB debugging?', choose 'Always allow', then run this script again."
fi
echo "Connected: $(tv shell getprop ro.product.model | tr -d '\r') (Android $(tv shell getprop ro.build.version.release | tr -d '\r'))"

# ---------------------------------------------------------------------------------------------
say "Installing $(basename "$APK")"
if ! tv install -r "$APK"; then
  fail "Installation failed.
Hints:
  - INSTALL_FAILED_UPDATE_INCOMPATIBLE: the TV has a build signed with another key.
    Uninstall it first (this unpairs the TV):
      adb -s $SERIAL shell dpm remove-active-admin $ADMIN   # only works for test-only builds
      adb -s $SERIAL uninstall $PKG
  - INSTALL_FAILED_VERSION_DOWNGRADE: the TV already has a newer version."
fi

# ---------------------------------------------------------------------------------------------
say "Making $PKG the device owner"
OWNERS="$(tv shell dumpsys device_policy 2>/dev/null | tr -d '\r' || true)"
if printf '%s\n' "$OWNERS" | grep -A4 -i 'Device Owner' | grep "$PKG" >/dev/null; then
  echo "Already device owner. Nothing to do."
else
  set +e
  DPM_OUT="$(tv shell dpm set-device-owner "$ADMIN" 2>&1 | tr -d '\r')"
  DPM_RC=$?
  set -e
  printf '%s\n' "$DPM_OUT"
  if ! printf '%s\n' "$DPM_OUT" | grep '^Success' >/dev/null; then
    if printf '%s\n' "$DPM_OUT" | grep -i 'account' >/dev/null; then
      fail "Device owner could NOT be set: there are accounts on this TV.
Android only allows a device owner on a device without accounts.
Fix:
  1. On the TV: Settings > Accounts & sign-in > remove EVERY account (Google and others),
     or factory-reset the TV and skip signing in.
  2. Run this script again.
  3. Sign in to Google again afterwards if the streaming apps need the Play Store.
     Adding an account after the device owner is set is fine."
    elif printf '%s\n' "$DPM_OUT" | grep -i 'already' >/dev/null; then
      fail "Device owner could NOT be set: this TV already has a device owner or several users.
Check with:  adb -s $SERIAL shell dumpsys device_policy | grep -i -A4 'device owner'
A factory reset removes an old device owner."
    else
      fail "Device owner could NOT be set (dpm exit code $DPM_RC). See the message above.
The usual cause is an account on the TV: remove all accounts and run this script again."
    fi
  fi
fi

# ---------------------------------------------------------------------------------------------
if [ "$KIOSK" -eq 1 ]; then
  say "Kiosk: disabling the stock launcher ($STOCK_LAUNCHER)"
  if tv shell pm disable-user --user 0 "$STOCK_LAUNCHER"; then
    tv shell cmd package set-home-activity "$ACTIVITY" >/dev/null 2>&1 || true
    echo "Villa Amano is now the home screen of this TV."
  else
    echo "WARNING: could not disable $STOCK_LAUNCHER (older Android TV uses com.google.android.tvlauncher)." >&2
    echo "         Check the launcher package with: adb -s $SERIAL shell pm list packages | grep -i launcher" >&2
  fi
  echo "Undo with:  adb -s $SERIAL shell pm enable $STOCK_LAUNCHER"
fi

# ---------------------------------------------------------------------------------------------
say "Starting Villa Amano"
tv shell am start -n "$ACTIVITY" >/dev/null || fail "The app could not be started. Try opening it from the TV's app list."

cat <<DONE

Done. The TV now shows a pairing code: link it to its room in the Operations Center (Smart TV).
Useful afterwards:
  adb -s $SERIAL shell pm list packages | grep -i -E 'netflix|youtube|disney|prime|amazon'
  adb disconnect $SERIAL
DONE
