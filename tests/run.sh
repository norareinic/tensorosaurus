#!/bin/bash
# Runs the Tensorosaurus tests in headless Chrome, render.js and ESLint (eslint.config.js), and prints the results.
# Usage: tests/run.sh        (exit code 0 = all passed)
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
if [ ! -x "$CHROME" ]; then
  echo "Chrome not found. Set CHROME=/path/to/chrome, or open index.html?test in a browser." >&2
  exit 2
fi
PROFILE="$(mktemp -d)"
trap 'rm -rf "$PROFILE"' EXIT
OUT="$("$CHROME" --headless=new --disable-gpu --window-size=1280,800 --no-first-run --no-default-browser-check \
  --user-data-dir="$PROFILE" --allow-file-access-from-files --virtual-time-budget=600000 \
  --dump-dom "file://$ROOT/index.html?test" 2>/dev/null)"
REPORT="$(printf '%s' "$OUT" | python3 -c '
import sys, re, html
m = re.search(r"<pre id=\"testSummary\"[^>]*>(.*?)</pre>", sys.stdin.read(), re.S)
print(html.unescape(m.group(1)) if m else "No test report found (the page did not finish loading the tests).")
')"
echo "$REPORT"
# render.js (no browser): a small drawing to PNG, SVG and PDF; skipped without Node
NODE_OK=1
if command -v node >/dev/null 2>&1; then
  printf '%s' '{"tensors":[{"id":"t1"},{"id":"t2","x":96}],"legs":[{"a":"t1","b":"t2"},{"a":"t1","dash":true}]}' > "$PROFILE/d.json"
  for x in png svg pdf; do
    case $x in png) SIG="PNG" ;; svg) SIG="<?xml" ;; pdf) SIG="%PDF-" ;; esac
    if node "$ROOT/rendering/render.js" "$PROFILE/d.json" "$PROFILE/d.$x" >/dev/null 2>"$PROFILE/err" && head -c 8 "$PROFILE/d.$x" | grep -aqF "$SIG"; then
      echo "ok   render.js: $x"
    else
      echo "FAIL render.js: $x"; sed 's/^/       /' "$PROFILE/err"; NODE_OK=0
    fi
  done
  # ESLint, fetched by npx the first time (needs the internet once), kept at this version
  if (cd "$ROOT" && npx --yes eslint@10.17.0 .) >"$PROFILE/lint" 2>&1; then
    echo "ok   lint"
  else
    echo "FAIL lint"; sed "s#$ROOT/##; s/^/       /" "$PROFILE/lint"; NODE_OK=0
  fi
else
  echo "skip render.js and lint: Node is not installed"
fi
echo "$REPORT" | grep -q "^PASSED all" && [ $NODE_OK = 1 ] && exit 0 || exit 1
