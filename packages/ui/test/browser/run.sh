#!/usr/bin/env bash
set -euo pipefail

work=$(mktemp -d)
trap 'rm -r -- "$work"' EXIT
bun x --no-install vite build test/browser --logLevel error --base ./ --outDir "$work/site"

XDG_CONFIG_HOME="$work/config" XDG_CACHE_HOME="$work/cache" timeout 30s "${CHROME_PATH:-chromium}" --headless --no-sandbox --allow-file-access-from-files --disable-gpu --no-first-run --no-default-browser-check --disable-background-networking --enable-logging=stderr \
  --user-data-dir="$work/profile" --virtual-time-budget=5000 --dump-dom "file://$work/site/index.html" > "$work/result.html" 2> "$work/chromium.log"
if rg -q 'data-result="passed"' "$work/result.html"; then
  echo "Picker lifecycle, Stepper reconciliation, TableSearch shortcuts and review skeleton widths passed"
else
  cat "$work/result.html"
  rg "CONSOLE" "$work/chromium.log" || true
  exit 1
fi
