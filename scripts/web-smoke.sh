#!/bin/sh
# Live smoke run of the web command (not part of the test suite): one search and
# three fetches against real services. Prints the header lines only.
set -u
web="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)/skills/web/scripts/web"
"$web" search "XState v5 setup function" -n 3 | grep -E '^(# web|WARN)'
for url in \
  "https://stately.ai/docs/setup" \
  "https://raw.githubusercontent.com/statelyai/xstate/main/README.md" \
  "https://x.com/jack/status/20"; do
  "$web" fetch --no-cache "$url" | grep -E '^# web fetch'
done
