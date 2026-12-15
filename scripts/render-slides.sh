#!/usr/bin/env bash
# Render report/PrivMeet_Final_Presentation.pptx to one JPEG per slide in site/slides/, for the
# website's slideshow (site/presentation.html). Run it again whenever the deck changes.
#
#   scripts/render-slides.sh
#
# Needs LibreOffice (soffice) and Poppler (pdftoppm), either installed or through Docker: set
# SLIDES_DOCKER_IMAGE to an image that has both, e.g. one built FROM debian with
# libreoffice-impress and poppler-utils.
set -euo pipefail
ROOT=$(git rev-parse --show-toplevel)
DECK="$ROOT/report/PrivMeet_Final_Presentation.pptx"
OUT="$ROOT/site/slides"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
cp "$DECK" "$TMP/deck.pptx"
# 144 dpi on a 13.33 in wide slide gives 1920 x 1080 pixels.
render='soffice --headless --convert-to pdf deck.pptx >/dev/null 2>&1 && pdftoppm -jpeg -jpegopt quality=85 -r 144 deck.pdf slide'
if [[ -n "${SLIDES_DOCKER_IMAGE:-}" ]]; then
  docker run --rm -v "$TMP:/w" -w /w "$SLIDES_DOCKER_IMAGE" sh -c "$render"
else
  (cd "$TMP" && sh -c "$render")
fi
rm -f "$OUT"/slide-*.jpg; mkdir -p "$OUT"
for f in "$TMP"/slide-*.jpg; do
  n=$(basename "$f" .jpg); n=${n#slide-}; n=$((10#$n))
  cp "$f" "$OUT/slide-$(printf %02d "$n").jpg"
done
ls "$OUT"/slide-*.jpg | wc -l | xargs echo "slides rendered:"
