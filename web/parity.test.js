// The headset and the phones must draw the same line. tools/test-quest.sh writes the
// headset's version of a stroke; this compares it with ours.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { InkTube, SIDES, fromWire, moveWire } from "./ink.js";

const file = process.env.PARITY_FILE;

test("the headset and phones build the same tube", { skip: !file && "run tools/test-quest.sh" }, () => {
  const quest = JSON.parse(fs.readFileSync(file, "utf8"));
  const tube = new InkTube();
  for (let i = 0; i < quest.wire.length; i += 4) tube.add(fromWire(quest.wire, i));
  tube.finish();
  assert.equal(tube.rings, quest.rings);
  assert.equal(quest.pos.length, tube.rings * SIDES * 3);
  let worst = 0;
  quest.pos.forEach((v, i) => { worst = Math.max(worst, Math.abs(v - tube.pos[i])); });
  assert.ok(worst < 1e-4, `off by ${worst} m`);
});

test("the headset and phones move a line to the same place", { skip: !file && "run tools/test-quest.sh" }, () => {
  const { from, p, q, to } = JSON.parse(fs.readFileSync(`${file}.move`, "utf8"));
  moveWire(from, p, q).forEach((v, i) => assert.ok(Math.abs(v - to[i]) <= 1, `point ${i}: ${v} and ${to[i]}`));
});
