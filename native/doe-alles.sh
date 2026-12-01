#!/usr/bin/env bash
# Villa Amano TV · alles in één keer op je Mac:
# branch naast je huidige werkmap zetten (stoort het andere project niet), sleutel + GitHub-secrets, pushen, bouw volgen.
set -euo pipefail
REPO="BLVJeezy/hotel-bilzen"; BR="claude/villa-amano-tv-v2"
cd "$(git rev-parse --show-toplevel)"
say() { printf '\n\033[1;33m▸ %s\033[0m\n' "$*"; }

say "Hulpmiddelen controleren"
if ! command -v brew >/dev/null; then echo "Homebrew ontbreekt: https://brew.sh"; exit 1; fi
command -v gh >/dev/null || brew install gh
if ! /usr/libexec/java_home -v 17 >/dev/null 2>&1 && ! command -v keytool >/dev/null; then brew install openjdk@17; fi
if [ -d /opt/homebrew/opt/openjdk@17/bin ]; then export PATH="/opt/homebrew/opt/openjdk@17/bin:$PATH"; fi
gh auth status >/dev/null 2>&1 || { say "Log in bij GitHub (browser opent)"; gh auth login -h github.com -p https -w; }
gh auth setup-git >/dev/null 2>&1 || true

say "Ondertekensleutel en GitHub-secrets"
REPO="$REPO" bash native/android/maak-sleutel.sh

say "Branch pushen"
git push -u origin "$BR"

say "GitHub bouwt de tv-app (± 5 minuten)…"
sleep 15
RUN=$(gh run list -R "$REPO" -b "$BR" -w "TV-app (APK)" -L 1 --json databaseId -q '.[0].databaseId' || true)
if [ -n "${RUN:-}" ]; then
  if gh run watch "$RUN" -R "$REPO" --exit-status; then
    say "✓ Klaar. De APK staat in cast/app.apk op de branch; Vercel maakt er een preview van."
    echo "  Test-tv instellen:  cd native/android && ./setup-tv.sh <ip-van-de-tv>"
  else
    say "✗ De bouw faalde. Kopieer de fout hieronder en stuur ze naar Claude:"
    gh run view "$RUN" -R "$REPO" --log-failed | tail -60
  fi
else
  echo "Geen bouw gevonden. Kijk op https://github.com/$REPO/actions"
fi
