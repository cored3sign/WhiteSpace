import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { TINTS, STROKES, inkOf, strokeIndex, rgb } from "./tints.js";
import { TINTS as NAMES, STROKES as STROKE_NAMES } from "../server/rooms.js";

const bright = (hex) => rgb(hex).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [bright(a), bright(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("the server, the phones and the headset have the same colors", () => {
  assert.deepEqual(Object.keys(TINTS), NAMES);
  const gd = fs.readFileSync(new URL("../quest/scripts/tints.gd", import.meta.url), "utf8");
  for (const [name, t] of Object.entries(TINTS)) {
    const line = gd.split("\n").find((l) => l.includes(`"${name}": {`));
    for (const v of Object.values(t)) assert.ok(line.includes(`"${v}"`), `${name} ${v}`);
  }
  const lines = gd.slice(gd.indexOf("const STROKES"));
  assert.deepEqual([...lines.matchAll(/^\t"(\w+)": \{/gm)].map((m) => m[1]), Object.keys(STROKES));
  for (const [name, s] of Object.entries(STROKES)) {
    const line = lines.split("\n").find((l) => l.includes(`"${name}": {`));
    for (const v of Object.values(s)) assert.ok(line.includes(`"${v}"`), `${name} ${v}`);
  }
});

test("ink stands out in every color", () => {
  for (const [name, t] of Object.entries(TINTS)) assert.ok(contrast(t.space, t.ink) >= 7, `${name}: ${contrast(t.space, t.ink)}`);
});

test("the server and the phones have the same stroke colors, and each can be seen", () => {
  assert.deepEqual(Object.keys(STROKES), STROKE_NAMES);
  for (const tint of Object.keys(TINTS)) {
    for (const name of STROKE_NAMES) {
      const seen = contrast(TINTS[tint].space, inkOf(tint, name).ink);
      assert.ok(seen >= 3, `${name} on ${tint}: ${seen}`);
    }
  }
});

test("a stroke without a color takes the ink of the space, and night has its own set", () => {
  assert.deepEqual(inkOf("butter"), { ink: TINTS.butter.ink, light: TINTS.butter.light });
  assert.equal(inkOf("mint", "red").ink, "#c4161c");
  assert.equal(inkOf("night", "red").ink, "#ff7a73");
  assert.deepEqual([undefined, "red", "pink", "mauve", "constructor"].map(strokeIndex), [0, 1, 7, 0, 0]);
});
