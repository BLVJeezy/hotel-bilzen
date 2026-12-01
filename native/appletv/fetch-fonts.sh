#!/bin/sh
# Fetches the three fonts of the Villa Amano design from the Google Fonts repository
# (github.com/google/fonts, all under the SIL Open Font License) into Fonts/.
# Run once from native/appletv, then build again:
#
#     ./fetch-fonts.sh
#
# The files are variable fonts; they are saved under plain names because the names in
# the repository contain brackets. The same names are listed in Info.plist (UIAppFonts).
set -eu

cd "$(dirname "$0")/Fonts"
BASE="https://raw.githubusercontent.com/google/fonts/main/ofl"

fetch() {
  # $1 = target file, $2 = path in the repository (brackets URL-encoded)
  echo "→ $1"
  curl --fail --silent --show-error --location --output "$1.part" "$BASE/$2"
  # A TrueType file starts with 00 01 00 00; refuse anything else (an error page, for example).
  if [ "$(head -c 4 "$1.part" | od -An -tx1 | tr -d ' \n')" != "00010000" ]; then
    rm -f "$1.part"
    echo "  $1: the download is not a TrueType font" >&2
    exit 1
  fi
  mv "$1.part" "$1"
}

fetch CormorantGaramond.ttf "cormorantgaramond/CormorantGaramond%5Bwght%5D.ttf"
fetch Jost.ttf              "jost/Jost%5Bwght%5D.ttf"
fetch Wittgenstein.ttf      "wittgenstein/Wittgenstein%5Bwght%5D.ttf"

echo "Done. Build the app again; the build log lists each font it copied."
