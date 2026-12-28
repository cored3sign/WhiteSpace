#!/bin/sh
# Tests the Quest app without a headset: the drawing code, that phones draw the same
# shapes, and a short game against a local server. Set GODOT to your Godot 4.3.
set -eu
cd "$(dirname "$0")/.."
GODOT="${GODOT:-godot}"
export PARITY_FILE="${TMPDIR:-/tmp}/whitespace-parity.json"

run() { perl -e 'alarm shift; exec @ARGV' 60 "$GODOT" --headless --xr-mode off --path quest --script "$1" 2>&1 | grep -E '^(ok|FAIL|     )|SCRIPT ERROR|Parse Error|at: .*res://' ; }

ROBIN_COLOR=$(node -e 'import("./web/people.js").then((m) => console.log(m.badge("Robin").color))'); export ROBIN_COLOR
"$GODOT" --headless --xr-mode off --path quest --import >/dev/null 2>&1 || true  # sounds and pictures

# The game plays while the drawing code is checked.
node quest/tests/play.mjs "$GODOT" > "$PARITY_FILE.play" 2>&1 & playing=$!
trap 'kill $playing 2>/dev/null || true' EXIT
out=$(run res://tests/unit.gd || true); echo "$out"
case "$out" in *FAIL*|*ERROR*|"") exit 1;; esac
node --test web/parity.test.js | grep -E '^(✔|✖|not ok|ok)'
node quest/tests/ways.mjs "$GODOT"
status=0; wait $playing || status=$?
cat "$PARITY_FILE.play"
exit $status
