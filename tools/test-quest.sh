#!/bin/sh
# Tests the Quest app without a headset: the drawing code, that phones draw the same
# shapes, and a short game against a local server. Set GODOT to your Godot 4.3.
set -eu
cd "$(dirname "$0")/.."
GODOT="${GODOT:-godot}"
export PARITY_FILE="${TMPDIR:-/tmp}/whitespace-parity.json"

run() { perl -e 'alarm shift; exec @ARGV' 60 "$GODOT" --headless --xr-mode off --path quest --script "$1" 2>&1 | grep -E '^(ok|FAIL|     |WORD)|SCRIPT ERROR|Parse Error|at: .*res://' ; }

out=$(run res://tests/unit.gd); echo "$out"
case "$out" in *FAIL*|*ERROR*|"") exit 1;; esac
node --test web/parity.test.js | grep -E '^(✔|✖|not ok|ok)'
node quest/tests/play.mjs "$GODOT"
