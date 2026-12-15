#!/usr/bin/env bash
# Builds report/main.pdf with TeX Live's XeLaTeX (three passes for the contents and lists),
# the Linux counterpart of build.ps1. Run from anywhere: report/build.sh
set -euo pipefail
cd "$(dirname "$0")"
for pass in 1 2 3; do
  if ! xelatex -interaction=nonstopmode -halt-on-error main.tex >/dev/null; then
    tail -40 main.log
    echo "BUILD FAILED on pass $pass"
    exit 1
  fi
done
pages=$(grep -o 'Output written on main.pdf ([0-9]* pages' main.log | grep -o '[0-9]*' | tail -1)
echo "BUILD OK: main.pdf, $pages pages"
