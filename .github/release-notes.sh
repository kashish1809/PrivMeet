#!/usr/bin/env bash
# Prints the docs/CHANGELOG.md section for a tag, for the GitHub release body:
#   .github/release-notes.sh v0.1.0-rc2   ->   the text under "## [0.1.0-rc2]"
# Fails when the section is missing or empty, so a release never goes out without notes.
set -euo pipefail
version="${1#v}"
notes=$(awk -v head="## [${version}]" '
  index($0, head) == 1 { on = 1; next }
  on && /^## \[/ { exit }
  on { print }
' "$(dirname "$0")/../docs/CHANGELOG.md" | sed -e '/./,$!d')
if [ -z "${notes//[[:space:]]/}" ]; then
  echo "docs/CHANGELOG.md has no notes under \"## [${version}]\"" >&2
  exit 1
fi
printf '%s\n\n' "$notes"
echo "Full changelog: https://github.com/${GITHUB_REPOSITORY:-kashish1809/PrivMeet}/blob/${1}/docs/CHANGELOG.md"
