#!/bin/bash
# Runs the Tensorosaurus tests in headless Chrome and prints the results.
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
  --user-data-dir="$PROFILE" --allow-file-access-from-files --virtual-time-budget=60000 \
  --dump-dom "file://$ROOT/index.html?test" 2>/dev/null)"
REPORT="$(printf '%s' "$OUT" | python3 -c '
import sys, re, html
m = re.search(r"<pre id=\"testSummary\"[^>]*>(.*?)</pre>", sys.stdin.read(), re.S)
print(html.unescape(m.group(1)) if m else "No test report found (the page did not finish loading the tests).")
')"
echo "$REPORT"
echo "$REPORT" | grep -q "^PASSED all" && exit 0 || exit 1
