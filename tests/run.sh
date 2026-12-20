#!/bin/bash
# Runs the Tensorosaurus tests in headless Chrome, render.js and ESLint (eslint.config.js), and prints the results.
# Usage: tests/run.sh           everything (exit code 0 = all passed)
#        tests/run.sh canvas    only the tests whose file or name contains "canvas"; no render.js, no ESLint
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
if [ ! -x "$CHROME" ]; then
  echo "Chrome not found. Set CHROME=/path/to/chrome, or open index.html?test in a browser." >&2
  exit 2
fi
PART="${1:-}"
QUERY="$(python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1]))' "$PART")"
PROFILE="$(mktemp -d)"
trap 'rm -rf "$PROFILE"' EXIT
OUT="$("$CHROME" --headless=new --disable-gpu --window-size=1280,800 --no-first-run --no-default-browser-check \
  --user-data-dir="$PROFILE" --allow-file-access-from-files --virtual-time-budget=5000000 \
  --dump-dom "file://$ROOT/index.html?test=$QUERY" 2>/dev/null)"
REPORT="$(printf '%s' "$OUT" | python3 -c '
import sys, re, html
m = re.search(r"<pre id=\"testSummary\"[^>]*>(.*?)</pre>", sys.stdin.read(), re.S)
print(html.unescape(m.group(1)) if m else "No test report found (the page did not finish loading the tests).")
')"
echo "$REPORT"
if [ -n "$PART" ]; then echo "$REPORT" | grep -q "^PASSED all"; exit; fi
# render.js (no browser): a small drawing to PNG, SVG and PDF, and the example figure script to a project file and a PNG;
# skipped without Node. LC_ALL=C: in UTF-8, grep does not find the signature of a PNG (its first byte is not UTF-8)
NODE_OK=1
if command -v node >/dev/null 2>&1; then
  printf '%s' '{"tensors":[{"id":"t1"},{"id":"t2","x":96}],"legs":[{"a":"t1","b":"t2"},{"a":"t1","dash":true}]}' > "$PROFILE/d.json"
  for job in "d.json png" "d.json svg" "d.json pdf" "script json" "script png"; do
    set -- $job
    case $1 in script) IN="$ROOT/rendering/examples/contraction.js"; OUT="$PROFILE/s.$2" ;; *) IN="$PROFILE/$1"; OUT="$PROFILE/d.$2" ;; esac
    case $2 in png) SIG="PNG" ;; svg) SIG="<?xml" ;; pdf) SIG="%PDF-" ;; json) SIG='{"version":' ;; esac
    NAME="$2"; [ "$1" = script ] && NAME="script → $2"
    if node "$ROOT/rendering/render.js" "$IN" "$OUT" >/dev/null 2>"$PROFILE/err" && head -c 12 "$OUT" | LC_ALL=C grep -aqF "$SIG"; then
      echo "ok   render.js: $NAME"
    else
      echo "FAIL render.js: $NAME"; sed 's/^/       /' "$PROFILE/err"; NODE_OK=0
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
